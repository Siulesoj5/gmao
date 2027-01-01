import { expect, it } from 'vitest';
import { periodoDe, periodosDe } from '../../../apps/server/src/features/plan/domain/periodos.ts';
import { sumarDias } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';
import { createTestServer } from '../support/server.ts';

it('los periodos van seguidos, y lo atrasado cae en el primero', () => {
  // El 1 de enero de 2027 es viernes.
  const s = periodosDe('2027-01-01', 'semana');
  expect(s).toHaveLength(10);
  expect(s.slice(0, 2)).toEqual([
    { desde: '2026-12-28', hasta: '2027-01-03' },
    { desde: '2027-01-04', hasta: '2027-01-10' },
  ]);
  expect(periodosDe('2027-01-15', 'mes')[1]).toEqual({ desde: '2027-02-01', hasta: '2027-02-28' });
  expect(periodosDe('2027-01-01', 'dia').at(-1)).toEqual({ desde: '2027-01-14', hasta: '2027-01-14' });
  expect(['2026-11-01', '2027-01-04', '2027-12-31'].map((d) => periodoDe(s, d))).toEqual([0, 1, -1]);
});

it('suma lo que hay puesto y lo que tocará, sin contarlo dos veces ni contar lo del proveedor', async () => {
  const s = createTestServer();
  const jefa = await s.persona({ rol: 'responsable' });
  const tec = await s.persona({ rol: 'tecnico', nombre: 'Luis' });
  await s.maquina({ codigo: 'M1' });
  const hoy = new Date().toISOString().slice(0, 10);
  const d = (n: number) => sumarDias(hoy, n);
  await s.db.batch([
    s.db.prepare('UPDATE usuarios SET horas_semana = 40'),
    s.db.prepare("INSERT INTO gamas (id, codigo, nombre, horas_estimadas) VALUES (901, 'G1', 'Engrase', 2)"),
    // Toca cada 7 días y la última vez fue hace 4: tocará dentro de 3 y de 10.
    s.db
      .prepare(
        `INSERT INTO planes (id, activo_id, titulo, frecuencia_tipo, frecuencia_valor, ultima_fecha, gama_id)
         VALUES (901, 1, 'Engrasar', 'dias', 7, ?, 901)`,
      )
      .bind(d(-4)),
  ]);
  const orden = (id: number, dia: string | null, horas: number | null, persona: number | null, ejecucion = 'interna') =>
    s.db
      .prepare(
        `INSERT INTO ordenes (id, activo_id, tipo, estado, titulo, solicitante_id, fecha_programada, horas_estimadas,
           asignado_id, ejecucion) VALUES (?, 1, 'correctiva', 'pendiente', 'T', ?, ?, ?, ?, ?)`,
      )
      .bind(id, jefa.id, dia, horas, persona, ejecucion);
  await s.db.batch([
    orden(901, d(-5), 3, tec.id),
    orden(902, d(1), 4, null),
    orden(903, d(1), null, tec.id),
    orden(904, d(1), 8, tec.id, 'externa'),
    orden(905, null, 6, null),
  ]);
  const ver = async (as = jefa) => (await s.api('GET', '/api/plan/carga', { as, query: { cada: 'dia' } })).data;
  const r = await ver();
  expect(r.periodos).toHaveLength(14);
  expect(r.periodos[0]).toMatchObject({ desde: hoy, firme: 3, trabajos: [{ orden_id: 901, atrasado: true }] });
  expect(r.periodos[1]).toMatchObject({ firme: 0, sin_persona: 4, sin_estimar: 1 });
  expect(r.periodos.map((p) => p.previsto)).toEqual([0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0]);
  expect(r.sin_dia).toEqual({ ordenes: 1, horas: 6 });
  // Con su orden ya abierta, esa vez solo cuenta como orden.
  await s.db.prepare('UPDATE ordenes SET plan_id = 901 WHERE id = 902').run();
  expect((await ver()).periodos.filter((p) => p.previsto).map((p) => p.desde)).toEqual([d(10)]);
  // Por semanas, las horas del equipo son las mismas que enseña el plan.
  const lunes = sumarDias(periodosDe(hoy, 'semana')[1]!.desde, 0);
  const plan = (await s.api('GET', '/api/plan', { as: jefa, query: { desde: lunes, hasta: sumarDias(lunes, 6) } }))
    .data;
  const libres = plan.personas.reduce((t, p) => t + p.dias.reduce((x, y) => x + y.libres, 0), 0);
  const semanas = (await s.api('GET', '/api/plan/carga', { as: jefa })).data;
  expect(semanas.periodos[1]!.capacidad).toBeCloseTo(libres, 2);
  const mal = await s.request('GET', '/api/plan/carga?cada=siglo', { as: jefa });
  expect(mal.status).toBe(400);
  expect((await s.request('GET', '/api/plan/carga', { as: tec })).status).toBe(403);
});
