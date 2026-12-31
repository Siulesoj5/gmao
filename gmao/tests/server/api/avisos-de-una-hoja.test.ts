import { describe, expect, it } from 'vitest';
import { leerPrioridad } from '../../../apps/server/src/features/ordenes/domain/importar.ts';
import { createTestServer } from '../support/server.ts';

describe('traer avisos de una hoja', () => {
  it('comprueba sin guardar, dice qué falla en cada fila y no entra ninguno si algo está mal', async () => {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'responsable' });
    const op = await s.persona({ rol: 'operador' });
    await s.maquina({ codigo: 'TOR-1', nombre: 'Torno' });
    const traer = (filas: object[], validar = false, as = jefe) =>
      s.api('POST', '/api/ordenes/importar', { as, body: { filas: filas as Record<string, unknown>[], validar } });
    const lista = async () => (await s.api('GET', '/api/ordenes', { as: jefe })).data;
    const buena = { maquina: 'tor-1', que_pasa: 'Pierde aceite', prioridad: 'Alta', desde: '30/12/2026' };
    expect((await traer([buena], false, op)).status).toBe(403);
    const { data } = await traer([
      buena,
      { maquina: 'XXX', que_pasa: 'Algo' },
      { maquina: 'Torno', que_pasa: 'PIERDE ACEITE' },
      { maquina: 'TOR-1' },
      { maquina: 'TOR-1', que_pasa: 'Otra', prioridad: 'muchísima' },
      { maquina: 'TOR-1', que_pasa: 'Otra más', desde: '2099-01-01' },
    ]);
    expect(data).toMatchObject({ total: 6, nuevas: 1, puestas: 0 });
    expect(data.errores.map((e) => [e.fila, e.tipo])).toEqual([
      [3, 'referencia'],
      [4, 'duplicado'],
      [5, 'dato'],
      [6, 'dato'],
      [7, 'dato'],
    ]);
    expect((await traer([buena], true)).data).toMatchObject({ nuevas: 1, puestas: 0 });
    expect(await lista()).toEqual([]);
    expect((await traer([buena, { maquina: 'TOR-1', que_pasa: 'No arranca', parada: 'sí' }])).data.puestas).toBe(2);
    expect((await lista()).map((o) => [o.titulo, o.estado, o.prioridad, o.maquina_parada])).toEqual([
      ['No arranca', 'aviso', 1, 1],
      ['Pierde aceite', 'aviso', 2, 0],
    ]);
    // Volver a cargar la misma hoja no los repite.
    expect((await traer([buena])).data.errores[0]).toMatchObject({ fila: 2, tipo: 'duplicado' });
  });

  it('no encuentra las máquinas de otra organización', async () => {
    const s = createTestServer();
    const jefe = await s.persona({ rol: 'responsable' });
    await s.db.prepare("INSERT INTO organizaciones (codigo, nombre) VALUES ('OTRA', 'Otra')").run();
    const otra = (await s.db.prepare("SELECT id FROM organizaciones WHERE codigo = 'OTRA'").first<{ id: number }>())!;
    await s.maquina({ codigo: 'AJENA', organizacion_id: otra.id });
    const { data } = await s.api('POST', '/api/ordenes/importar', {
      as: jefe,
      body: { filas: [{ maquina: 'AJENA', que_pasa: 'Algo' }] },
    });
    expect(data.errores[0]).toMatchObject({ tipo: 'referencia' });
  });

  it('entiende la prioridad con número o con nombre', () => {
    expect([1, '4', 'Urgente', 'NORMAL', '', null].map(leerPrioridad)).toEqual([1, 4, 1, 3, null, null]);
    expect(() => leerPrioridad('5')).toThrow(/no es una prioridad/);
  });
});
