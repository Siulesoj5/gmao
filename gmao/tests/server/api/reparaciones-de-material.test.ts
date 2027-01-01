import { describe, expect, it } from 'vitest';
import { precioReparada, sePuede } from '../../../apps/server/src/features/almacen/domain/reparaciones.ts';
import { createTestServer } from '../support/server.ts';

describe('reglas de las piezas que se arreglan', () => {
  it('nada sirve sin comprobarlo', () => {
    expect(sePuede('comprobar', 'reparando')).toBe(false);
    expect(sePuede('comprobar', 'por_comprobar')).toBe(true);
    expect(sePuede('tirar', 'apta')).toBe(false);
  });
  it('vale lo que valía más el arreglo, entre las que quedan bien', () => {
    // (3 × 20 + 30) / 2 = 45
    expect(precioReparada({ valor: 20, cantidad: 3, coste: 30 }, 2)).toBe(45);
    // Quitada de una máquina: solo el arreglo. 50 / 1 = 50
    expect(precioReparada({ valor: 0, cantidad: 1, coste: 50 }, 1)).toBe(50);
  });
});

async function taller() {
  const s = await createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const pieza = async (codigo: string) =>
    (
      await s.api('POST', '/api/almacen/repuestos', {
        as: jefe,
        body: { codigo, descripcion: `Motor ${codigo}`, precio: 100 },
      })
    ).data.id;
  const almacen_id = (await s.db.prepare("SELECT id FROM almacenes WHERE codigo = 'GEN'").first<number>('id'))!;
  const apuntar = (body: object, as = tec) =>
    s.api('POST', '/api/almacen/reparaciones', { as, body: { que_le_pasa: 'Quemado', ...body } as never });
  const paso = (id: number, accion: string, mas: object = {}, as = jefe) =>
    s.api('POST', '/api/almacen/reparaciones/{id}/paso', { as, params: { id }, body: { accion, ...mas } as never });
  const lista = async () => (await s.api('GET', '/api/almacen/reparaciones', { as: tec })).data;
  const ver = async (id: number) =>
    (await s.api('GET', '/api/almacen/repuestos/{id}', { as: jefe, params: { id } })).data;
  return { s, admin, jefe, tec, pieza, almacen_id, apuntar, paso, lista, ver };
}

describe('piezas que se arreglan y vuelven al almacén', () => {
  it('la de una máquina no cuenta hasta que se comprueba, y entra a lo que costó', async () => {
    const t = await taller();
    const { s, jefe, tec, almacen_id } = t;
    const a = await t.pieza('M-1');
    const proveedor_id = (
      await s.api('POST', '/api/proveedores', { as: t.admin, body: { codigo: 'BOB', nombre: 'Bobinados' } })
    ).data.id;
    expect((await t.apuntar({ repuesto_id: a, cantidad: 1, orden_id: 99999 })).status).toBe(400);
    const { id } = (await t.apuntar({ repuesto_id: a, cantidad: 2 })).data;
    expect((await t.paso(id, 'enviar', {}, tec)).status).toBe(403);
    expect((await t.paso(id, 'comprobar', { aptas: 2, almacen_id, texto: 'x' })).status).toBe(409);
    expect((await t.paso(id, 'enviar', { proveedor_id, prevista: '2020-01-01' })).status).toBe(200);
    const fuera = (await s.api('GET', '/api/externos/pendientes', { as: jefe })).data;
    expect(fuera.find((x) => x.ruta === '/almacen/reparaciones')).toMatchObject({ clase: 'por_volver', tarde: true });
    expect((await t.paso(id, 'arreglada', { coste: 80 })).status).toBe(400);
    expect((await t.paso(id, 'arreglada', { coste: 80, texto: 'Rebobinado' })).status).toBe(200);
    expect((await t.ver(a)).existencias).toBe(0);
    const comprobar = { aptas: 1, almacen_id, texto: 'Gira y no se calienta' };
    expect((await t.paso(id, 'comprobar', comprobar)).status).toBe(400);
    expect((await t.paso(id, 'comprobar', { ...comprobar, resto: 'otra_vez' })).status).toBe(200);
    // De los 80 €, 40 son de la que vale y 40 siguen con la otra.
    expect(await t.ver(a)).toMatchObject({ existencias: 1, precio: 40 });
    const [otra, buena] = await t.lista();
    expect(otra).toMatchObject({ estado: 'por_reparar', cantidad: 1, coste: 40 });
    expect(buena).toMatchObject({ id, estado: 'apta', aptas: 1, coste: 40 });
    expect(buena!.pasos.map((p) => p.paso)).toEqual(['apuntada', 'enviada', 'arreglada', 'comprobada']);
    expect((await t.paso(otra!.id, 'tirar', { texto: 'El eje está roto' })).status).toBe(200);
    expect((await t.paso(otra!.id, 'enviar')).status).toBe(409);
  });

  it('la que sale del almacén deja de contar y conserva lo que valía', async () => {
    const t = await taller();
    const { s, jefe, almacen_id } = t;
    const a = await t.pieza('M-2');
    await s.api('PUT', '/api/almacen/repuestos/{id}/control', {
      as: jefe,
      params: { id: a },
      body: { control: 'serie' },
    });
    await s.api('POST', '/api/almacen/movimientos', {
      as: jefe,
      body: {
        ...{ tipo: 'entrada', repuesto_id: a, almacen_id, cantidad: 2, precio: 100 },
        lotes: [{ codigo: 'S1' }, { codigo: 'S2' }],
      },
    });
    const { lotes } = (await s.api('GET', '/api/almacen/repuestos/{id}/lotes', { as: jefe, params: { id: a } })).data;
    const lote_id = lotes.find((l) => l.codigo === 'S1')!.id;
    const body = { repuesto_id: a, cantidad: 1, almacen_id };
    expect((await t.apuntar({ ...body, lote_id })).status).toBe(403);
    expect((await t.apuntar(body, jefe)).status).toBe(400);
    expect((await t.apuntar({ ...body, lote_id, cantidad: 5 }, jefe)).status).toBe(409);
    const { id } = (await t.apuntar({ ...body, lote_id }, jefe)).data;
    expect((await t.ver(a)).existencias).toBe(1);
    await t.paso(id, 'arreglada', { coste: 20, texto: 'Rodamientos nuevos' });
    const comprobar = (codigo: string) =>
      t.paso(id, 'comprobar', { aptas: 1, almacen_id, texto: 'Bien', lotes: [{ codigo }] });
    expect((await comprobar('S2')).status).toBe(409);
    expect((await comprobar('S1')).status).toBe(200);
    // (1 × 100 + 1 × 120) / 2 = 110
    expect(await t.ver(a)).toMatchObject({ existencias: 2, precio: 110 });
  });
});
