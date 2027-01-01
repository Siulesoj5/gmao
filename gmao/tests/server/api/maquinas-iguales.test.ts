import { expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

it('compara las del mismo modelo o clase que se ven, en las fechas pedidas', async () => {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const org = await s.organizacion({ codigo: 'OTRA', nombre: 'Otra' });
  const [a, b] = [await s.maquina({ codigo: 'T-1', clase: 'TOR' }), await s.maquina({ codigo: 'T-2', clase: 'TOR' })];
  await s.maquina({ codigo: 'F-1', clase: 'FRE' });
  const ajena = await s.maquina({ codigo: 'T-9', clase: 'TOR', organizacion_id: org });
  for (const id of [a, b, ajena])
    await s.db.prepare("INSERT INTO usos (activo_id, fecha, horas) VALUES (?, '2026-05-01', 400)").bind(id).run();
  const averia = (id: number, fin: string, parada: number | null) =>
    s.db
      .prepare(
        "INSERT INTO ordenes (activo_id, tipo, estado, titulo, fin, horas_parada) VALUES (?, 'correctiva', 'cerrada', 'x', ?, ?)",
      )
      .bind(id, `${fin} 10:00:00`, parada)
      .run();
  await averia(a, '2026-05-02', 4);
  await averia(a, '2026-05-09', null);
  await averia(a, '2025-05-09', 90);
  const pedir = async (query: object = {}) =>
    (
      await s.api('GET', '/api/indicadores/iguales', {
        as: jefe,
        query: { desde: '2026-01-01', hasta: '2026-12-31', ...query },
      })
    ).data;
  let d = await pedir();
  expect(d.grupos).toMatchObject([{ tipo: 'clase', cuantas: 2 }]);
  expect(d.grupo).toBe(d.grupos[0]!.clave);
  expect(d.maquinas).toMatchObject([
    { codigo: 'T-1', averias: 2, con_parada: 1, mtbf: 200, mttr: 4 },
    { codigo: 'T-2', averias: 0, mtbf: null, disponibilidad: 100 },
  ]);
  const clase = (await s.db
    .prepare('SELECT clase_id FROM activos WHERE id = ?')
    .bind(a)
    .first<{ clase_id: number }>())!;
  await s.db
    .prepare("INSERT INTO modelos_maquina (id, fabricante, nombre, clase_id) VALUES (70, 'Haas', 'ST-20', ?)")
    .bind(clase.clase_id)
    .run();
  await s.db.prepare('UPDATE activos SET modelo_id = 70 WHERE id IN (?, ?)').bind(a, b).run();
  d = await pedir();
  expect(d.grupo).toBe('modelo-70');
  expect(d.maquinas).toHaveLength(2);
  // Un grupo que no existe o no se ve no devuelve nada.
  expect(await pedir({ grupo: 'clase-999' })).toMatchObject({ grupo: null, maquinas: [] });
  const mal = await s.request('GET', '/api/indicadores/iguales?desde=2026-02-01&hasta=2026-01-01', { as: jefe });
  expect(mal.status).toBe(400);
});
