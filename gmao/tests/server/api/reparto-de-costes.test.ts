import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const ANIO = new Date().getUTCFullYear();

describe('repartir el coste de una orden', () => {
  it('cambia en qué máquina y centro cuenta, no el total', async () => {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'responsable' });
    const lector = await s.persona({ rol: 'consulta' });
    const [compresor, torno] = [await s.maquina({ codigo: 'COM-01' }), await s.maquina({ codigo: 'TOR-01' })];
    await s.db.prepare("INSERT INTO centros_coste (codigo, nombre) VALUES ('MEC', 'Mecanizado')").run();
    await s.db.prepare("UPDATE activos SET centro_coste = 'MANT' WHERE id = ?").bind(compresor).run();
    const { id } = (
      await s.api('POST', '/api/ordenes', {
        as: jefe,
        body: { activo_id: compresor, tipo: 'correctiva', titulo: 'Pierde aire', prioridad: 3 } as never,
      })
    ).data;
    await s.db
      .prepare("UPDATE ordenes SET estado = 'cerrada', fin = ?, coste_externo = 200 WHERE id = ?")
      .bind(`${ANIO}-01-01T08:00:00Z`, id)
      .run();
    const params = { id };
    const poner = async (partes: object[], as = jefe) =>
      (
        await s.api('PUT', '/api/costes/ordenes/{id}/reparto', {
          ...{ as, params },
          body: { partes: partes as never, motivo: 'Lo usan los dos' },
        })
      ).status;
    const costes = async () => (await s.api('GET', '/api/costes', { as: jefe, query: { anio: ANIO } as never })).data;
    expect((await costes()).por_centro).toEqual([{ codigo: 'MANT', nombre: 'Mantenimiento general', total: 200 }]);

    const partes = [
      { activo_id: compresor, pct: 50 },
      { activo_id: torno, pct: 30 },
      { centro_coste: 'MEC', pct: 20 },
    ];
    expect(await poner(partes, lector)).toBe(403);
    expect(await poner([partes[0]!, partes[1]!])).toBe(400);
    expect(await poner([partes[0]!, { activo_id: 999, pct: 50 }])).toBe(400);
    expect(await poner(partes)).toBe(200);
    const c = await costes();
    expect([c.real, c.sin_maquina]).toEqual([200, 40]);
    expect(c.por_maquina.map((m) => [m.codigo, m.externo, m.total])).toEqual([
      ['COM-01', 100, 100],
      ['TOR-01', 60, 60],
    ]);
    expect(c.por_centro.map((x) => [x.codigo, x.total])).toEqual([
      ['MANT', 100],
      [null, 60],
      ['MEC', 40],
    ]);
    const r = (await s.api('GET', '/api/costes/ordenes/{id}/reparto', { as: lector, params })).data;
    expect(r).toMatchObject({ coste: 200, motivo: 'Lo usan los dos', puede_repartir: false });
    expect(r.partes.map((p) => p.importe)).toEqual([100, 60, 40]);

    expect(await poner([])).toBe(200);
    expect(await poner([])).toBe(409);
    expect((await costes()).por_maquina).toHaveLength(1);
  });
});
