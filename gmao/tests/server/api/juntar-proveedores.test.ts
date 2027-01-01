import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function casa() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador' });
  const tecnico = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-01' });
  const sql = (q: string) => s.db.prepare(q).run();
  const uno = async <T>(q: string) => (await s.db.prepare(q).first<T>())!;
  await sql(`INSERT INTO proveedores (id, codigo, nombre, telefono, nif) VALUES
    (71, 'RS', 'Rodasur', '', 'B12345674'), (72, 'RS2', 'Rodasur S.L.', '961234567', ''), (73, 'X', 'Gruas', '', '')`);
  const mirar = (queda = 71, quita = 72) =>
    s.api('GET', '/api/proveedores/repetidos/juntar', { as: admin, query: { queda, quita } });
  const juntar = (queda_id = 71, quita_id = 72, as = admin) =>
    s.api('POST', '/api/proveedores/repetidos/juntar', { as, body: { queda_id, quita_id, motivo: 'Es la misma' } });
  const ficha = async (id: number) => (await s.api('GET', '/api/proveedores/{id}', { as: admin, params: { id } })).data;
  return { s, admin, tecnico, torno, sql, uno, mirar, juntar, ficha };
}

describe('juntar proveedores repetidos', () => {
  it('pasa lo que está vivo, deja lo terminado y suma sus cifras', async () => {
    const { s, admin, torno, sql, uno, mirar, juntar, ficha } = await casa();
    await sql(`UPDATE activos SET proveedor_id = 72, vendedor_id = 72 WHERE id = ${torno}`);
    const version = await uno<{ version: number }>(`SELECT version FROM activos WHERE id = ${torno}`);
    await sql(`INSERT INTO ordenes (id, activo_id, tipo, titulo, estado, proveedor_id, coste_externo, fin) VALUES
      (801, ${torno}, 'correctiva', 'Abierta', 'en_curso', 72, 0, NULL),
      (802, ${torno}, 'correctiva', 'Cerrada', 'cerrada', 72, 150, '2026-10-01 10:00:00'),
      (803, ${torno}, 'correctiva', 'Suya', 'cerrada', 71, 50, '2026-10-02 10:00:00')`);
    await sql(`INSERT INTO pedidos (id, proveedor_id, estado) VALUES (901, 72, 'pedido'), (902, 72, 'recibido')`);
    await sql(
      `INSERT INTO repuestos (id, codigo, descripcion, proveedor_id) VALUES (501, 'A', 'a', 72), (502, 'B', 'b', 72)`,
    );
    await sql(`INSERT INTO repuesto_proveedores (repuesto_id, proveedor_id, habitual) VALUES
      (501, 71, 0), (501, 72, 1), (502, 72, 1)`);
    await sql(`INSERT INTO proveedor_alcance (organizacion_id, proveedor_id, fabricante, trato) VALUES
      (1, 71, 'SKF', 'preferente'), (1, 72, 'skf', 'excluido'), (1, 72, 'FAG', 'preferente')`);

    const p = (await mirar()).data;
    expect(p).toMatchObject({ impide: [], completa: ['teléfono'] });
    expect(p.pasa).toEqual(
      expect.arrayContaining([
        { que: 'Máquinas que lleva', cuantos: 1 },
        { que: 'Órdenes abiertas', cuantos: 1 },
        { que: 'Pedidos sin recibir', cuantos: 1 },
        { que: 'Repuestos que vende', cuantos: 2 },
      ]),
    );
    expect(p.ojo).toHaveLength(1);
    expect((await juntar()).status).toBe(201);

    expect(await uno(`SELECT proveedor_id, vendedor_id, version FROM activos WHERE id = ${torno}`)).toEqual({
      ...{ proveedor_id: 71, vendedor_id: 71, version: version.version + 2 },
    });
    const ids = async (q: string) => (await s.db.prepare(q).all()).results.map((f) => Object.values(f));
    expect(await ids('SELECT id, proveedor_id FROM ordenes ORDER BY id')).toEqual([
      [801, 71],
      [802, 72],
      [803, 71],
    ]);
    expect(await ids('SELECT id, proveedor_id FROM pedidos ORDER BY id')).toEqual([
      [901, 71],
      [902, 72],
    ]);
    expect(await ids('SELECT repuesto_id, proveedor_id, habitual FROM repuesto_proveedores ORDER BY 1')).toEqual([
      [501, 71, 1],
      [502, 71, 1],
    ]);
    expect(await ids('SELECT fabricante, proveedor_id, trato FROM proveedor_alcance ORDER BY 1')).toEqual([
      ['FAG', 71, 'preferente'],
      ['SKF', 71, 'preferente'],
    ]);
    // 150 € de la cerrada del que se quitó y 50 € de la suya.
    const queda = await ficha(71);
    expect(queda).toMatchObject({
      telefono: '961234567',
      nif: 'B12345674',
      juntados: [{ id: 72, motivo: 'Es la misma' }],
    });
    expect(queda.estadisticas).toMatchObject({ coste_intervenciones: 200, intervenciones_terminadas: 2, pedidos: 2 });
    expect(await ficha(72)).toMatchObject({ activo: 0, juntado_en: { id: 71 } });

    // Ya no se vuelve a dar de alta ni a juntar.
    const volver = await s.api('PUT', '/api/proveedores/{id}', {
      ...{ as: admin, params: { id: 72 }, body: { codigo: 'RS2', nombre: 'Rodasur S.L.', activo: true } },
    });
    expect(volver.status).toBe(409);
    expect((await juntar(73, 72)).status).toBe(409);
    expect((await juntar(73, 71)).status).toBe(201);
    expect((await ficha(73)).estadisticas.coste_intervenciones).toBe(200);
  });

  it('no junta dos empresas ni lo que está a medias', async () => {
    const { torno, sql, mirar, juntar } = await casa();
    await sql("UPDATE proveedores SET nif = '12345678Z' WHERE id = 73");
    expect((await mirar(71, 73)).data.impide[0]).toContain('NIF distinto');
    expect((await juntar(71, 73)).status).toBe(409);
    await sql(
      `INSERT INTO ordenes (id, activo_id, tipo, titulo, estado) VALUES (801, ${torno}, 'correctiva', 'x', 'pendiente')`,
    );
    await sql("INSERT INTO ofertas (orden_id, proveedor_id, pide) VALUES (801, 71, 'x'), (801, 72, 'x')");
    expect((await mirar()).data.impide[0]).toContain('orden 801');
    await sql('UPDATE proveedores SET activo = 0 WHERE id = 72');
    expect((await mirar(72, 71)).data.impide[0]).toContain('de baja');
    expect((await mirar(71, 71)).status).toBe(400);
    expect((await mirar(71, 999)).status).toBe(404);
  });

  it('dice cuáles se parecen hasta que se separan, y solo lo hace quien cuida las tablas comunes', async () => {
    const { s, admin, tecnico, juntar } = await casa();
    const lista = async () => (await s.api('GET', '/api/proveedores/repetidos', { as: admin })).data;
    expect(await lista()).toMatchObject({ total: 1, parejas: [{ a: { id: 71 }, b: { id: 72 }, porque: 'nombre' }] });
    const separar = (a_id: number, b_id: number) =>
      s.api('POST', '/api/proveedores/repetidos/distintos', { as: admin, body: { a_id, b_id, motivo: 'Dos sedes' } });
    expect((await separar(72, 71)).status).toBe(200);
    expect((await separar(71, 999)).status).toBe(404);
    expect((await lista()).total).toBe(0);
    expect((await juntar(71, 72, tecnico)).status).toBe(403);
    expect((await s.api('GET', '/api/proveedores/repetidos', { as: tecnico })).status).toBe(403);
  });
});
