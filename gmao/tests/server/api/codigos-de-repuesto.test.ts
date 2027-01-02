import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const nuevo = async (codigo: string, descripcion: string, mas: object = {}) =>
    (
      await s.api('POST', '/api/almacen/repuestos', {
        as: jefe,
        body: { codigo, descripcion, parecido_motivo: 'Es otro', ...mas },
      })
    ).data.id;
  const a = await nuevo('ROD-1', 'Rodamiento 6205', { fabricante: 'SKF', referencia_fabricante: '6205-2RS' });
  const b = await nuevo('FIL-1', 'Filtro de aceite');
  const poner = (
    id: number,
    codigos: { codigo: string; tipo: 'barras' | 'proveedor' | 'antiguo'; nota?: string }[],
    as = jefe,
  ) => s.api('PUT', '/api/almacen/repuestos/{id}/codigos', { as, params: { id }, body: { codigos } });
  const leer = async (codigo: string, as = jefe) =>
    (await s.api('GET', '/api/almacen/leer', { as, query: { codigo } })).data;
  const fila = (id: number) => s.db.prepare('SELECT * FROM repuestos WHERE id = ?').bind(id).first();
  return { s, jefe, a, b, nuevo, poner, leer, fila };
}

describe('otros códigos de los repuestos', () => {
  it('se encuentra por cualquiera, sin mirar mayúsculas ni espacios, y dice por cuál', async () => {
    const t = await taller();
    expect((await t.poner(t.a, [{ codigo: '84 1234 5678', tipo: 'barras' }])).status).toBe(200);
    expect((await t.leer('8412345678')).repuestos).toMatchObject([{ codigo: 'ROD-1', por: 'barras' }]);
    expect((await t.leer('rod-1')).repuestos).toMatchObject([{ id: t.a, por: 'codigo' }]);
    expect((await t.leer('6205-2rs')).repuestos).toMatchObject([{ id: t.a, por: 'referencia' }]);
    expect(await t.leer('NADA')).toEqual({ repuestos: [], huecos: [], maquinas: [] });
  });

  it('un código es de un solo repuesto', async () => {
    const t = await taller();
    await t.poner(t.a, [{ codigo: '841', tipo: 'barras' }]);
    expect((await t.poner(t.b, [{ codigo: '84 1', tipo: 'barras' }])).status).toBe(409);
    expect((await t.poner(t.b, [{ codigo: 'rod-1', tipo: 'antiguo' }])).status).toBe(409);
    const dos = [
      { codigo: 'X 1', tipo: 'barras' as const },
      { codigo: 'x1', tipo: 'proveedor' as const },
    ];
    expect((await t.poner(t.b, dos)).status).toBe(400);
    const consulta = await t.s.persona({ rol: 'consulta' });
    expect((await t.poner(t.b, [], consulta)).status).toBe(403);
  });

  it('al cambiarle el código se sigue encontrando por el de antes, y no se le da a otro', async () => {
    const t = await taller();
    const r = await t.s.api('PUT', '/api/almacen/repuestos/{id}', {
      ...{ as: t.jefe, params: { id: t.b }, body: { codigo: 'FIL-0001', descripcion: 'Filtro de aceite' } },
    });
    expect(r.status).toBe(200);
    expect((await t.leer('FIL-1')).repuestos).toMatchObject([{ codigo: 'FIL-0001', por: 'antiguo' }]);
    const otro = await t.s.api('POST', '/api/almacen/repuestos', {
      ...{ as: t.jefe, body: { codigo: 'FIL-1', descripcion: 'Junta tórica' } },
    });
    expect(otro.status).toBe(409);
  });

  it('un hueco: se lee, se ve lo que hay, y los de otra empresa no salen', async () => {
    const t = await taller();
    const al = (await t.s.db.prepare('SELECT id FROM almacenes LIMIT 1').first<{ id: number }>())!.id;
    await t.s.db
      .prepare("INSERT INTO existencias (repuesto_id, almacen_id, cantidad, hueco) VALUES (?, ?, 4, 'A-12')")
      .bind(t.a, al)
      .run();
    expect((await t.leer('a-12')).huecos).toMatchObject([{ almacen_id: al, hueco: 'A-12' }]);
    expect((await t.s.api('GET', '/api/almacen/huecos', { as: t.jefe })).data).toMatchObject([
      { hueco: 'A-12', repuestos: 1 },
    ]);
    const query = { almacen_id: al, hueco: 'A-12' };
    const d = await t.s.api('GET', '/api/almacen/huecos/contenido', { as: t.jefe, query });
    expect(d.data.repuestos).toMatchObject([{ codigo: 'ROD-1', cantidad: 4 }]);
    const org = await t.s.organizacion({ codigo: 'OTRA', nombre: 'Otra' });
    const ajeno = await t.s.persona({ rol: 'responsable', organizacion_id: org });
    expect((await t.leer('A-12', ajeno)).huecos).toEqual([]);
    expect((await t.s.api('GET', '/api/almacen/huecos/contenido', { as: ajeno, query })).status).toBe(404);
  });
});
