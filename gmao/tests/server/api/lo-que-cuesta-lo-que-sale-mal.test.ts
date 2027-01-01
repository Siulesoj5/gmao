import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-1' });
  const nueva = async (titulo: string, origen: 'cliente' | 'trabajo' = 'cliente') =>
    (
      await s.api('POST', '/api/no-conformidades', {
        as: jefe,
        body: { titulo, origen, detectada: '2026-05-01', descripcion: 'Mide de más', requisito: 'Plano 12' },
      })
    ).data.id;
  /** Una orden terminada que costó lo que se dice. */
  const orden = async (fin: string, externo: number, mas: { tipo?: string; creada?: string; pieza?: number } = {}) => {
    const r = await s.db
      .prepare(
        `INSERT INTO ordenes (activo_id, tipo, estado, titulo, creada, fin, coste_externo, elemento_id)
         VALUES (?, ?, 'terminada', 'Arreglo', ?, ?, ?, ?)`,
      )
      .bind(
        torno,
        mas.tipo ?? 'correctiva',
        `${mas.creada ?? fin} 08:00:00`,
        `${fin} 10:00:00`,
        externo,
        mas.pieza ?? null,
      )
      .run();
    return Number(r.meta.last_row_id);
  };
  const apuntar = async (nc: number, orden_id: number, as = jefe) =>
    (await s.request('POST', `/api/no-conformidades/${nc}/ordenes`, { as, body: { orden_id } })).status;
  const ver = async (nc: number, as = jefe) =>
    (await s.api('GET', '/api/no-conformidades/{id}/coste', { as, params: { id: nc } })).data;
  const total = async (desde = '2026-01-01', hasta = '2026-12-31') =>
    (await s.api('GET', '/api/costes/sale-mal', { as: jefe, query: { desde, hasta } })).data;
  const gasto = async (importe: number, nc: number, mas: object = {}) =>
    (
      await s.api('POST', '/api/costes/cargos', {
        as: jefe,
        body: {
          ...{ clase: 'gasto', partida: 'externo', concepto: 'Repetir piezas', importe, fecha: '2026-06-10' },
          ...{ no_conformidad_id: nc, ...mas },
        },
      })
    ).data as { id: number };
  return { s, jefe, tec, torno, nueva, orden, apuntar, ver, total, gasto };
}

describe('lo que cuesta lo que sale mal', () => {
  it('una no conformidad suma sus órdenes y sus gastos, y cada orden cuenta en una sola', async () => {
    const t = await taller();
    const nc = await t.nueva('Ejes fuera de medida');
    const otra = await t.nueva('Otra cosa');
    const o = await t.orden('2026-05-20', 300);
    expect(await t.apuntar(nc, o, t.tec)).toBe(403);
    expect(await t.apuntar(nc, 999)).toBe(400);
    expect(await t.apuntar(nc, o)).toBe(201);
    expect(await t.apuntar(nc, o)).toBe(409);
    expect(await t.apuntar(otra, o)).toBe(409);
    const g = await t.gasto(200, nc);
    // Lo que vuelve de un gasto es de la misma no conformidad aunque no se diga.
    await t.s.api('POST', '/api/costes/cargos', {
      as: t.jefe,
      body: {
        ...{ clase: 'recuperacion', partida: 'externo', concepto: 'Abono', importe: 50, fecha: '2026-07-01' },
        de_cargo_id: g.id,
      },
    });
    const x = await t.ver(nc);
    expect(x).toMatchObject({ gastado: 500, recuperado: 50, ordenes: [{ id: o, importe: 300, apuntada: true }] });
    expect(x.gastos).toHaveLength(2);
    const d = await t.total();
    expect(d).toMatchObject({ total: 500, recuperado: 50, de_clientes: 500, averias: 300 });
    expect(d.partes).toEqual({ arreglar: 300, gastos: 200, repetidas: 0, material: 0 });
    expect(d.no_conformidades).toMatchObject([{ id: nc, importe: 500, recuperado: 50 }]);
    expect(d.por_mes).toHaveLength(12);
    expect(d.por_mes.filter((m) => m.importe)).toEqual([
      { mes: '2026-05', importe: 300 },
      { mes: '2026-06', importe: 200 },
    ]);
    await t.s.api('DELETE', '/api/no-conformidades/{id}/ordenes/{orden}', { as: t.jefe, params: { id: nc, orden: o } });
    expect((await t.ver(nc)).gastado).toBe(200);
  });

  it('una avería repetida es la misma pieza en 90 días, y no se cuenta dos veces', async () => {
    const t = await taller();
    const pieza = (await t.s.db.prepare('SELECT id FROM tax_elementos LIMIT 1').first<{ id: number }>())!.id;
    const primera = await t.orden('2026-03-01', 100, { pieza });
    const vuelve = await t.orden('2026-03-21', 80, { creada: '2026-03-20', pieza });
    await t.orden('2026-06-25', 70, { creada: '2026-06-24', pieza }); // Más de 90 días después.
    await t.orden('2026-03-22', 60, { creada: '2026-03-21' }); // No dice qué pieza.
    let d = await t.total();
    expect(d).toMatchObject({ total: 80, averias: 310, resto: 0 });
    expect(d.averias_repetidas).toMatchObject([{ orden_id: vuelve, antes_id: primera, importe: 80 }]);
    expect(await t.apuntar(await t.nueva('Rodamiento mal montado', 'trabajo'), vuelve)).toBe(201);
    d = await t.total();
    expect(d).toMatchObject({ total: 80, de_clientes: 0, partes: { arreglar: 80, repetidas: 0 } });
    expect(d.averias_repetidas).toEqual([]);
  });

  it('del material que llegó mal solo cuenta el que se tiró, y las piezas malas se cuentan sin valorarlas', async () => {
    const t = await taller();
    await t.s.db.exec(`INSERT INTO proveedores (id, codigo, nombre) VALUES (50, 'P', 'Rodasur');
      INSERT INTO repuestos (id, codigo, descripcion) VALUES (50, 'ROD-1', 'Rodamiento');
      INSERT INTO pedidos (id, proveedor_id, estado) VALUES (50, 50, 'recibido');
      INSERT INTO pedido_lineas (id, pedido_id, repuesto_id, cantidad, precio) VALUES (50, 50, 50, 10, 12.5);`);
    const alm = (await t.s.db.prepare('SELECT id FROM almacenes LIMIT 1').first<{ id: number }>())!.id;
    for (const destino of ['desechar', 'devolver'])
      await t.s.db
        .prepare(
          `INSERT INTO revisiones_entrada (pedido_linea_id, almacen_id, cantidad, aceptada, rechazada, destino, decidido)
           VALUES (50, ?, 5, 1, 4, ?, '2026-08-01 10:00:00')`,
        )
        .bind(alm, destino)
        .run();
    await t.s.db
      .prepare(
        `INSERT INTO produccion (activo_id, fecha, minutos_planificados, piezas, piezas_buenas) VALUES (?, '2026-08-01', 480, 100, 93)`,
      )
      .bind(t.torno)
      .run();
    expect(await t.total()).toMatchObject({ total: 50, partes: { material: 50 }, piezas: 100, piezas_malas: 7 });
    expect((await t.total('2026-09-01')).total).toBe(0);
  });

  it('sin permiso de costes no se ven los importes, y lo de una repetida pasa a la que sigue', async () => {
    const t = await taller();
    const nc = await t.nueva('Ejes fuera de medida');
    const sigue = await t.nueva('Ejes de 20 mal');
    expect(await t.apuntar(nc, await t.orden('2026-05-20', 300))).toBe(201);
    await t.gasto(200, nc);
    const sin = await t.ver(nc, t.tec).catch(() => null);
    if (sin) expect(sin).toMatchObject({ gastado: null, gastos: [], ordenes: [{ importe: null }] });
    expect((await t.s.request('GET', '/api/costes/sale-mal', { as: t.tec })).status).toBe(403);
    await t.s.api('POST', '/api/no-conformidades/{id}/estado', {
      as: t.jefe,
      params: { id: nc },
      body: { estado: 'duplicada', duplicada_de: sigue, texto: '' },
    });
    expect((await t.ver(sigue)).gastado).toBe(500);
    expect(await t.apuntar(nc, await t.orden('2026-05-21', 10))).toBe(409);
  });
});
