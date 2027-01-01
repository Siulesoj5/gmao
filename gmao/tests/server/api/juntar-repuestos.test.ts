import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function almacen() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const jefe = await s.persona({ rol: 'responsable' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const fresa = await s.maquina({ codigo: 'FRE-01' });
  const gen = (await s.db.prepare("SELECT id FROM almacenes WHERE codigo = 'GEN'").first<{ id: number }>())!.id;
  const nuevo = async (codigo: string, mas: object = {}) =>
    (
      await s.api('POST', '/api/almacen/repuestos', {
        as: jefe,
        body: { codigo, descripcion: `Rodamiento 6205 ${codigo}`, parecido_motivo: 'x', ...mas },
      })
    ).data.id;
  const a = await nuevo('ROD-1');
  const b = await nuevo('ROD-2');
  const entra = (repuesto_id: number, cantidad: number, precio: number, mas: object = {}) =>
    s.api('POST', '/api/almacen/movimientos', {
      as: jefe,
      body: { tipo: 'entrada', repuesto_id, almacen_id: gen, cantidad, precio, ...mas },
    });
  const ficha = async (id: number) =>
    (await s.api('GET', '/api/almacen/repuestos/{id}', { as: admin, params: { id } })).data;
  const juntar = (as = admin, queda_id = a, quita_id = b) =>
    s.api('POST', '/api/almacen/repetidos/juntar', { as, body: { queda_id, quita_id, motivo: 'Es la misma pieza' } });
  const mirar = (queda = a, quita = b) =>
    s.api('GET', '/api/almacen/repetidos/juntar', { as: admin, query: { queda, quita } });
  /** Lo que dicen los movimientos de cada uno, que tiene que ser lo que hay. */
  const cuentas = async (id: number) =>
    (await s.db
      .prepare(
        `SELECT COALESCE((SELECT SUM(cantidad) FROM movimientos WHERE repuesto_id = ?1), 0) AS apuntado,
           COALESCE((SELECT SUM(cantidad) FROM existencias WHERE repuesto_id = ?1), 0) AS hay`,
      )
      .bind(id)
      .first())!;
  return { s, admin, jefe, torno, fresa, gen, a, b, nuevo, entra, ficha, juntar, mirar, cuentas };
}

describe('juntar repuestos repetidos', () => {
  it('junta existencias y precio, y el otro queda de baja diciendo cuál es ahora', async () => {
    const { s, admin, a, b, entra, ficha, juntar, mirar, cuentas } = await almacen();
    await entra(a, 10, 6);
    await entra(b, 5, 9);
    // (10 · 6 + 5 · 9) / 15 = 105 / 15 = 7
    expect((await mirar()).data).toMatchObject({ precio: 7, impide: [], quita: { existencias: 5 } });
    expect((await juntar()).status).toBe(201);
    expect(await ficha(a)).toMatchObject({
      ...{ existencias: 15, precio: 7, juntado_en: null },
      juntados: [{ codigo: 'ROD-2', motivo: 'Es la misma pieza' }],
    });
    expect(await ficha(b)).toMatchObject({ existencias: 0, activo: 0, juntado_en: { id: a, codigo: 'ROD-1' } });
    expect(await cuentas(a)).toEqual({ apuntado: 15, hay: 15 });
    expect(await cuentas(b)).toEqual({ apuntado: 0, hay: 0 });

    // El que se quitó ya no se mueve ni se vuelve a usar, ni se junta otra vez.
    const otra = await entra(b, 1, 1);
    expect([otra.status, JSON.stringify(otra.data)]).toEqual([409, expect.stringContaining('usa ROD-1')]);
    const volver = await s.api('PUT', '/api/almacen/repuestos/{id}', {
      ...{ as: admin, params: { id: b }, body: { codigo: 'ROD-2', descripcion: 'Rodamiento', activo: true } },
    });
    expect(volver.status).toBe(409);
    expect((await juntar()).status).toBe(409);
  });

  it('lo de las órdenes abiertas pasa y lo de las cerradas se queda', async () => {
    const { s, jefe, torno, gen, a, b, entra, juntar, cuentas } = await almacen();
    await entra(a, 10, 6);
    await entra(b, 10, 6);
    const orden = async (estado: string) => {
      const o = await s.db
        .prepare(
          `INSERT INTO ordenes (activo_id, tipo, titulo, estado) VALUES (?, 'correctiva', 'x', ?)
           RETURNING id`,
        )
        .bind(torno, estado)
        .first<{ id: number }>();
      await s.db
        .prepare(
          `INSERT INTO movimientos (repuesto_id, almacen_id, tipo, cantidad, precio, orden_id)
           VALUES (?, ?, 'salida', -2, 6, ?)`,
        )
        .bind(b, gen, o!.id)
        .run();
      await s.db.prepare('UPDATE existencias SET cantidad = cantidad - 2 WHERE repuesto_id = ?').bind(b).run();
      await s.db
        .prepare('INSERT INTO orden_reservas (orden_id, repuesto_id, cantidad) VALUES (?, ?, 3)')
        .bind(o!.id, b)
        .run();
      return o!.id;
    };
    const abierta = await orden('en_curso');
    const cerrada = await orden('cerrada');
    await s.db
      .prepare('INSERT INTO orden_reservas (orden_id, repuesto_id, cantidad) VALUES (?, ?, 1)')
      .bind(abierta, a)
      .run();
    expect((await juntar()).status).toBe(201);
    const de = async (tabla: string, o: number) =>
      (await s.db.prepare(`SELECT repuesto_id, cantidad FROM ${tabla} WHERE orden_id = ?`).bind(o).all()).results;
    expect(await de('movimientos', abierta)).toEqual([{ repuesto_id: a, cantidad: -2 }]);
    expect(await de('orden_reservas', abierta)).toEqual([{ repuesto_id: a, cantidad: 4 }]);
    expect(await de('movimientos', cerrada)).toEqual([{ repuesto_id: b, cantidad: -2 }]);
    expect(await de('orden_reservas', cerrada)).toEqual([{ repuesto_id: b, cantidad: 3 }]);
    // 10 del que se queda y 10 - 2 - 2 del otro.
    expect(await cuentas(a)).toEqual({ apuntado: 16, hay: 16 });
    expect(await cuentas(b)).toEqual({ apuntado: 0, hay: 0 });
    expect((await s.api('GET', '/api/almacen/repuestos', { as: jefe })).status).toBe(200);
  });

  it('pasa las listas de piezas, avisa de dónde estaban los dos y guarda los equivalentes', async () => {
    const { s, torno, fresa, a, b, nuevo, mirar, juntar } = await almacen();
    const c = await nuevo('ROD-3');
    await s.db
      .prepare(
        'INSERT INTO repuestos_activos (repuesto_id, activo_id, cantidad) VALUES (?, ?, 1), (?, ?, 2), (?, ?, 4)',
      )
      .bind(a, torno, b, torno, b, fresa)
      .run();
    await s.db
      .prepare(
        `INSERT INTO repuesto_equivalentes (repuesto_a, repuesto_b, sentido) VALUES (?, ?, 'ambos'), (?, ?, 'b_por_a')`,
      )
      .bind(a, b, b, c)
      .run();
    const p = (await mirar()).data;
    expect(p.pasa).toEqual([{ que: 'Máquinas en las que va', cuantos: 2 }]);
    expect(p.ojo).toEqual(['En TOR-01 están los dos: se queda la cantidad de ROD-1']);
    expect((await juntar()).status).toBe(201);
    const { results } = await s.db
      .prepare('SELECT repuesto_id, activo_id, cantidad FROM repuestos_activos ORDER BY activo_id')
      .all();
    expect(results).toEqual([
      { repuesto_id: a, activo_id: torno, cantidad: 1 },
      { repuesto_id: a, activo_id: fresa, cantidad: 4 },
    ]);
    const versiones = await s.db
      .prepare('SELECT numero, json_array_length(piezas) AS n FROM activo_listas WHERE activo_id = ? ORDER BY numero')
      .bind(torno)
      .all();
    expect(versiones.results).toEqual([
      { numero: 1, n: 2 },
      { numero: 2, n: 1 },
    ]);
    expect(
      (await s.db.prepare('SELECT repuesto_a, repuesto_b, sentido FROM repuesto_equivalentes').all()).results,
    ).toEqual([{ repuesto_a: a, repuesto_b: c, sentido: 'b_por_a' }]);
  });

  it('con lotes, cada uno conserva el suyo y los del mismo código se suman', async () => {
    const { s, a, b, entra, juntar, cuentas } = await almacen();
    await s.db.prepare("UPDATE repuestos SET control = 'lote'").run();
    await entra(a, 3, 6, { lotes: [{ codigo: 'L1', cantidad: 3 }] });
    await entra(b, 7, 6, {
      lotes: [
        { codigo: 'L1', cantidad: 2 },
        { codigo: 'L2', cantidad: 5 },
      ],
    });
    expect((await juntar()).status).toBe(201);
    const { results } = await s.db
      .prepare(
        `SELECT l.codigo, SUM(m.cantidad) AS hay FROM movimientos m JOIN lotes l ON l.id = m.lote_id
          WHERE m.repuesto_id = ?1 AND l.repuesto_id = ?1 GROUP BY l.codigo ORDER BY l.codigo`,
      )
      .bind(a)
      .all();
    expect(results).toEqual([
      { codigo: 'L1', hay: 5 },
      { codigo: 'L2', hay: 5 },
    ]);
    expect(await cuentas(b)).toEqual({ apuntado: 0, hay: 0 });
  });

  it('lo pedido que falta por llegar entra ya en el que se queda', async () => {
    const { s, jefe, gen, a, b, juntar, cuentas } = await almacen();
    await s.db.prepare("INSERT INTO proveedores (codigo, nombre) VALUES ('P', 'P')").run();
    await s.db
      .prepare("INSERT INTO pedidos (proveedor_id, estado) VALUES (1, 'parcial'), (1, 'recibido'), (1, 'pedido')")
      .run();
    await s.db
      .prepare(
        `INSERT INTO pedido_lineas (pedido_id, repuesto_id, cantidad, recibida, precio)
         VALUES (1, ?1, 5, 2, 4), (2, ?1, 3, 3, 4), (3, ?1, 1, 0, 4)`,
      )
      .bind(b)
      .run();
    expect((await juntar()).status).toBe(201);
    const { results } = await s.db.prepare('SELECT pedido_id, repuesto_id FROM pedido_lineas ORDER BY id').all();
    expect(results.map((x) => x.repuesto_id)).toEqual([a, b, a]);
    const r = await s.request('POST', '/api/almacen/pedidos/1/recepcion', {
      ...{ as: jefe, body: { almacen_id: gen, lineas: [{ linea_id: 1, cantidad: 3 }] } },
    });
    expect([r.status, r.status < 300 ? '' : await r.text()]).toEqual([200, '']);
    expect(await cuentas(a)).toEqual({ apuntado: 3, hay: 3 });
  });

  it('no deja si harían falsas las cuentas, y dice por qué', async () => {
    const { s, jefe, gen, a, nuevo, mirar, juntar, admin } = await almacen();
    const kilos = await nuevo('ROD-KG', { unidad: 'kg' });
    expect((await mirar(a, kilos)).data.impide[0]).toContain('ud y kg');
    expect((await juntar(admin, a, kilos)).status).toBe(409);
    expect((await mirar(a, a)).status).toBe(400);
    const d = await nuevo('ROD-4');
    await s.db.prepare("UPDATE repuestos SET control = 'serie' WHERE id IN (?, ?)").bind(a, d).run();
    await s.db
      .prepare("INSERT INTO lotes (organizacion_id, repuesto_id, codigo) VALUES (1, ?, 'S1'), (1, ?, 'S1')")
      .bind(a, d)
      .run();
    expect((await mirar(a, d)).data.impide).toEqual([expect.stringContaining('S1')]);
    await s.db.prepare("INSERT INTO recuentos (almacen_id, nombre) VALUES (?, 'x')").bind(gen).run();
    await s.db
      .prepare('INSERT INTO recuento_lineas (recuento_id, repuesto_id, prevista) VALUES (1, ?, 0)')
      .bind(a)
      .run();
    expect((await mirar(a, d)).data.impide[0]).toContain('recuento abierto');
    // Toca el catálogo de todos: quien solo lleva el almacén puede ver los repetidos, pero no juntarlos.
    expect((await juntar(jefe)).status).toBe(403);
    expect((await s.api('GET', '/api/almacen/repetidos', { as: jefe })).status).toBe(200);
  });

  it('enseña los que se parecen hasta que se dice en qué se diferencian', async () => {
    const { s, jefe } = await almacen();
    await s.db
      .prepare(
        "INSERT INTO repuestos (codigo, descripcion) VALUES ('T-1', 'Tornillo M8x20'), ('T-2', 'Tornillos M8x20'), ('T-3', 'Tuerca M8')",
      )
      .run();
    const lista = async () => (await s.api('GET', '/api/almacen/repetidos', { as: jefe })).data;
    const r = await lista();
    expect(r).toMatchObject({ total: 1, parejas: [{ a: { codigo: 'T-1' }, b: { codigo: 'T-2' } }] });
    await s.api('POST', '/api/almacen/repetidos/distintos', {
      ...{ as: jefe, body: { repuesto_id: r.parejas[0]!.b.id, motivo: 'De inoxidable' } },
    });
    expect((await lista()).total).toBe(0);
  });
});
