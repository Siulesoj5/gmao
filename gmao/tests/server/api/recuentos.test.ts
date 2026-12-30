import { describe, expect, it } from 'vitest';
import { precioSinEntrada } from '../../../apps/server/src/features/almacen/domain/valoracion.ts';
import { createTestServer } from '../support/server.ts';

async function almacen() {
  const s = await createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const nuevo = async (codigo: string) =>
    (await s.api('POST', '/api/almacen/repuestos', { as: jefe, body: { codigo, descripcion: `Pieza ${codigo}` } })).data
      .id;
  const [a, b, c] = [await nuevo('A-1'), await nuevo('B-1'), await nuevo('C-1')];
  const gen = (await s.db.prepare("SELECT id FROM almacenes WHERE codigo = 'GEN'").first<{ id: number }>())!.id;
  const dos = (await s.api('POST', '/api/almacen/almacenes', { as: admin, body: { codigo: 'DOS', nombre: 'Dos' } }))
    .data.id;
  const mover = (tipo: 'entrada' | 'ajuste', repuesto_id: number, cantidad: number, precio?: number) =>
    s.api('POST', '/api/almacen/movimientos', {
      as: jefe,
      body: { tipo, repuesto_id, almacen_id: gen, cantidad, ...(precio === undefined ? {} : { precio }) },
    });
  const ver = async (id: number) =>
    (await s.api('GET', '/api/almacen/repuestos/{id}', { as: jefe, params: { id } })).data;
  const hay = async (id: number) =>
    Object.fromEntries((await ver(id)).por_almacen.filter((x) => x.cantidad).map((x) => [x.almacen_id, x.cantidad]));
  return { s, admin, jefe, tec, a, b, c, gen, dos, mover, ver, hay };
}

describe('recuento de un almacén', () => {
  it('no enseña lo que dice el programa hasta contar, y ajusta la diferencia aunque se saque algo después', async () => {
    const { s, jefe, tec, a, b, c, gen, mover, hay, ver } = await almacen();
    await mover('entrada', a, 10, 2);
    await mover('entrada', b, 5, 1);
    const abrir = (as = jefe) =>
      s.api('POST', '/api/almacen/recuentos', { as, body: { almacen_id: gen, nombre: 'Enero' } });
    expect((await abrir(tec)).status).toBe(403);
    const { id } = (await abrir()).data;
    expect((await abrir()).status).toBe(409);
    const leer = async () => (await s.api('GET', '/api/almacen/recuentos/{id}', { as: tec, params: { id } })).data;
    expect(JSON.stringify(await leer())).not.toContain('"habia":10');
    const contar = (repuesto: number, contada: number) =>
      s.api('PUT', '/api/almacen/recuentos/{id}/repuestos/{repuesto}', {
        as: tec,
        params: { id, repuesto },
        body: { contada },
      });
    await contar(a, 7);
    expect((await contar(a, 8)).status).toBe(200);
    // Apareció uno que no se esperaba.
    await contar(c, 1);
    expect(await leer()).toMatchObject({ total: 3, contadas: 2, diferencias: 2 });
    expect((await leer()).lineas.find((l) => l.repuesto_id === a)).toMatchObject({
      ...{ habia: 10, contada: 8, anterior: 7, diferencia: -2 },
    });
    // Después de contar entran 4: no se pierden al cerrar.
    await mover('entrada', a, 4, 2);
    const cerrar = (justificacion = '', as = jefe) =>
      s.api('POST', '/api/almacen/recuentos/{id}/cerrar', { as, params: { id }, body: { justificacion } });
    expect((await cerrar('x', tec)).status).toBe(403);
    expect((await cerrar()).status).toBe(400);
    expect(await hay(a)).toEqual({ [gen]: 14 });
    expect((await cerrar('B-1 está detrás de la prensa')).data).toEqual({ ajustes: 2 });
    expect(await hay(a)).toEqual({ [gen]: 12 });
    expect(await hay(b)).toEqual({ [gen]: 5 });
    expect(await hay(c)).toEqual({ [gen]: 1 });
    expect((await ver(a)).movimientos[0]).toMatchObject({ tipo: 'ajuste', cantidad: -2, recuento_id: id });
    expect((await cerrar('otra vez')).status).toBe(409);
    expect((await contar(a, 1)).status).toBe(409);
  });

  it('si después de contar ha salido más de lo contado, pide contarlo otra vez', async () => {
    const { s, jefe, a, gen, mover } = await almacen();
    await mover('entrada', a, 10, 2);
    const { id } = (
      await s.api('POST', '/api/almacen/recuentos', { as: jefe, body: { almacen_id: gen, nombre: 'Enero' } })
    ).data;
    await s.api('PUT', '/api/almacen/recuentos/{id}/repuestos/{repuesto}', {
      ...{ as: jefe, params: { id, repuesto: a }, body: { contada: 3 } },
    });
    await mover('ajuste', a, 5);
    const r = await s.api('POST', '/api/almacen/recuentos/{id}/cerrar', { as: jefe, params: { id }, body: {} });
    expect(r.status).toBe(409);
  });
});

describe('traslados', () => {
  it('mueven sin cambiar el total ni el precio, y no pasan de lo que hay ni cambian de dueño', async () => {
    const { s, admin, jefe, tec, a, gen, dos, mover, ver, hay } = await almacen();
    await mover('entrada', a, 10, 2);
    const trasladar = (cantidad: number, a_id = dos, as = jefe) =>
      s.api('POST', '/api/almacen/traslados', { as, body: { repuesto_id: a, de_id: gen, a_id, cantidad } });
    expect((await trasladar(4, dos, tec)).status).toBe(403);
    expect((await trasladar(11)).status).toBe(409);
    expect((await trasladar(4, gen)).status).toBe(400);
    expect((await trasladar(4)).status).toBe(201);
    expect(await hay(a)).toEqual({ [gen]: 6, [dos]: 4 });
    expect(await ver(a)).toMatchObject({ existencias: 10, precio: 2, consumo_12_meses: 0 });
    const prov = (
      await s.api('POST', '/api/proveedores', { as: admin, body: { codigo: 'P', nombre: 'P', tipo: 'repuestos' } })
    ).data.id;
    const ajeno = (
      await s.api('POST', '/api/almacen/almacenes', {
        as: admin,
        body: { codigo: 'CON', nombre: 'Consigna', tipo: 'consigna', propietario_id: prov },
      })
    ).data.id;
    expect((await trasladar(1, ajeno)).status).toBe(409);
  });
});

describe('corregir un movimiento', () => {
  it('apunta el contrario una sola vez y devuelve el precio medio', async () => {
    const { s, jefe, a, gen, mover, ver, hay } = await almacen();
    await mover('entrada', a, 10, 2);
    await mover('entrada', a, 10, 4);
    expect((await ver(a)).precio).toBe(3);
    const mal = (await ver(a)).movimientos[0]!.id;
    const corregir = (id: number, motivo = 'Eran de otra pieza') =>
      s.api('POST', '/api/almacen/movimientos/{id}/corregir', { as: jefe, params: { id }, body: { motivo } });
    expect((await corregir(mal, '')).status).toBe(400);
    expect((await corregir(mal)).status).toBe(200);
    expect(await hay(a)).toEqual({ [gen]: 10 });
    const r = await ver(a);
    expect(r.precio).toBe(2);
    expect(r.movimientos[0]).toMatchObject({ cantidad: -10, corrige_id: mal });
    expect((await corregir(mal)).status).toBe(409);
    expect((await corregir(r.movimientos[0]!.id)).status).toBe(409);
    await mover('ajuste', a, 3);
    expect((await corregir(r.movimientos.at(-1)!.id)).status).toBe(409);
  });

  // A mano: 20 a 3 € son 60 €. Sin 10 a 4 € quedan 20 € en 10 unidades, a 2 €.
  it('despeja el precio medio de la fórmula de entrada', () => {
    expect(precioSinEntrada(20, 3, 10, 4)).toBe(2);
    expect(precioSinEntrada(10, 3, 10, 3)).toBe(3);
    expect(precioSinEntrada(11, 1, 10, 5)).toBe(1);
  });
});
