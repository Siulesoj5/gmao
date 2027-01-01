import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const mes = (atras: number) => {
  const h = new Date();
  return new Date(Date.UTC(h.getUTCFullYear(), h.getUTCMonth() - atras, 10)).toISOString().slice(0, 10);
};

async function almacen() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const org = await s.organizacion();
  const ajeno = await s.persona({ rol: 'responsable', organizacion_id: org });
  const r = (
    await s.api('POST', '/api/almacen/repuestos', {
      as: jefe,
      body: { codigo: 'COR-1', descripcion: 'Correa', stock_minimo: 2, stock_maximo: 6 },
    })
  ).data.id;
  await s.db.prepare('UPDATE repuestos SET precio = 10').run();
  const almacen = (await s.api('GET', '/api/almacen/almacenes', { as: jefe })).data[0]!.id;
  const mover = (tipo: string, cantidad: number, dia: string) =>
    s.db
      .prepare('INSERT INTO movimientos (repuesto_id, almacen_id, tipo, cantidad, creado) VALUES (?, ?, ?, ?, ?)')
      .bind(r, almacen, tipo, cantidad, `${dia} 10:00:00`)
      .run();
  const ver = async (query = {}, as = jefe) =>
    s.api('GET', '/api/almacen/repuestos/{id}/prevision', { as, params: { id: r }, query });
  return { s, jefe, ajeno, r, mover, ver };
}

describe('previsión de un repuesto', () => {
  it('cuenta los meses enteros desde que se empezó, sin las devoluciones ni el mes de ahora', async () => {
    const t = await almacen();
    await t.mover('entrada', 50, mes(8));
    for (const m of [7, 6, 5, 4, 3, 2, 1]) await t.mover('salida', -3, mes(m));
    await t.mover('devolucion', 1, mes(4));
    await t.mover('salida', -40, new Date().toISOString().slice(0, 10));
    const { data } = await t.ver();
    expect(data.meses.map((m) => m.gastado)).toEqual([3, 3, 3, 2, 3, 3, 3]);
    expect(data).toMatchObject({ patron: 'regular', pocos_meses: false });
    expect(data.al_mes).toBeGreaterThan(2.7);
    expect((await t.ver({}, t.ajeno)).data.meses).toEqual([]);
  });

  it('prueba otra forma de pedir sin cambiar el repuesto', async () => {
    const t = await almacen();
    await t.mover('entrada', 50, mes(8));
    for (const m of [7, 6, 5, 4, 3, 2, 1]) await t.mover('salida', -3, mes(m));
    expect((await t.ver()).data).toMatchObject({ plazo: null, ahora: null, propuesta: null });
    const { data } = await t.ver({ plazo: 5, punto: 0, cantidad: 3 });
    // Ahora: al quedar 2, se piden 6 − 2 = 4.
    expect(data.ahora).toMatchObject({ punto: 2, cantidad: 4 });
    expect(data.propuesta).toMatchObject({ punto: 0, cantidad: 3, falto: 0, dias_sin: 0, pedidos: 7 });
    expect(data.propuesta!.dinero).toBeLessThan(data.ahora!.dinero);
    const r = await t.s.db.prepare('SELECT stock_minimo, stock_maximo, punto_pedido FROM repuestos').first();
    expect(r).toEqual({ stock_minimo: 2, stock_maximo: 6, punto_pedido: null });
    expect((await t.ver({ punto: 1, cantidad: 0 })).status).toBe(400);
  });
});
