import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

/**
 * Datos de un periodo, preparados a mano para poder comprobar el resultado:
 *  - TOR-01: 300 h de uso, 2 averías (4 h y 6 h de parada, 100 € y 50 €).
 *  - FRE-01: 100 h de uso, 1 avería (2 h de parada, 300 €) y una preventiva de 3 h de trabajo.
 * Total: 400 h, 3 fallos, 12 h de parada.
 *   MTBF = 400 / 3 = 133,33… → 133,3 h        MTTR = 12 / 3 = 4 h
 *   Disponibilidad = 400 / 412 = 97,087… % → 97,09 %
 *   Preventivo = 3 h / (1 + 1 + 1 + 3) h = 50 %
 */
async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const torno = await s.maquina({ codigo: 'TOR-01', nombre: 'Torno paralelo', clase: 'TOR' });
  const fresa = await s.maquina({ codigo: 'FRE-01', nombre: 'Fresadora', clase: 'FRE' });
  const ins = (
    activo: number,
    tipo: string,
    parada: number | null,
    coste: number | null,
    modo: string | null,
    fin: string,
  ) =>
    s.db
      .prepare(
        `INSERT INTO ordenes (activo_id, tipo, estado, titulo, solicitante_id, fin, horas_trabajo, horas_parada,
           coste_materiales, modo) VALUES (?, ?, 'cerrada', 'x', ?, ?, ?, ?, ?, ?)`,
      )
      .bind(activo, tipo, jefe.id, fin, tipo === 'preventiva' ? 3 : 1, parada, coste, modo)
      .run();
  await ins(torno, 'correctiva', 4, 100, 'VIB', '2027-01-10 10:00:00');
  await ins(torno, 'correctiva', 6, 50, 'NOI', '2027-01-20 10:00:00');
  await ins(fresa, 'correctiva', 2, 300, 'VIB', '2027-01-25 10:00:00');
  await ins(fresa, 'preventiva', null, null, null, '2027-01-26 10:00:00');
  // Fuera del periodo: no cuenta.
  await ins(fresa, 'correctiva', 50, 9999, 'BRD', '2026-06-01 10:00:00');
  await s.db
    .prepare('INSERT INTO usos (activo_id, usuario_id, fecha, horas) VALUES (?, ?, ?, ?), (?, ?, ?, ?)')
    .bind(torno, jefe.id, '2027-01-05', 300, fresa, jefe.id, '2027-01-06', 100)
    .run();
  return { s, jefe, torno };
}
const periodo = { desde: '2027-01-01', hasta: '2027-01-31' };

describe('indicadores', () => {
  it('disponibilidad de cada máquina, igual que el resumen de esa máquina', async () => {
    const { s, jefe, torno } = await taller();
    const { data } = await s.api('GET', '/api/indicadores/disponibilidad', { as: jefe, query: periodo });
    const porId = Object.fromEntries(data.maquinas.map((m) => [m.activo_id, m]));
    // TOR-01: 300 / (300 + 4 + 6) = 96,774… → 96,77 %. FRE-01: 100 / (100 + 2) = 98,039… → 98,04 %.
    expect(porId[torno]).toEqual({
      activo_id: torno,
      horas_funcionamiento: 300,
      horas_parada: 10,
      disponibilidad: 96.77,
    });
    expect(data.maquinas.map((m) => m.disponibilidad).sort()).toEqual([96.77, 98.04]);
    const solo = await s.api('GET', '/api/indicadores/resumen', { as: jefe, query: { ...periodo, activo_id: torno } });
    expect(solo.data.disponibilidad).toBe(96.77);
  });

  it('MTBF, MTTR, disponibilidad y proporción de preventivo del periodo', async () => {
    const { s, jefe } = await taller();
    const { data } = await s.api('GET', '/api/indicadores/resumen', { as: jefe, query: periodo });
    expect(data).toMatchObject({
      horas_funcionamiento: 400,
      fallos: 3,
      horas_parada: 12,
      mtbf: 133.3,
      mttr: 4,
      disponibilidad: 97.09,
      porcentaje_preventivo: 50,
    });
  });

  it('Pareto de averías por máquina, por modo de fallo y por coste', async () => {
    const { s, jefe } = await taller();
    const pareto = async (dimension: 'activo' | 'modo', medida: 'numero' | 'coste') =>
      (await s.api('GET', '/api/indicadores/pareto', { as: jefe, query: { ...periodo, dimension, medida } })).data
        .barras;

    expect(await pareto('activo', 'numero')).toEqual([
      { clave: 'TOR-01 · Torno paralelo', valor: 2, porcentaje: 66.7, acumulado: 66.7 },
      { clave: 'FRE-01 · Fresadora', valor: 1, porcentaje: 33.3, acumulado: 100 },
    ]);
    expect((await pareto('modo', 'numero')).map((b) => [b.clave, b.valor])).toEqual([
      ['VIB · Vibración', 2],
      ['NOI · Ruido', 1],
    ]);
    // 300 € de 450 € = 66,7 %; 150 € = 33,3 %
    expect((await pareto('activo', 'coste')).map((b) => [b.valor, b.porcentaje])).toEqual([
      [300, 66.7],
      [150, 33.3],
    ]);
  });

  it('filtra por máquina', async () => {
    const { s, jefe, torno } = await taller();
    const { data } = await s.api('GET', '/api/indicadores/resumen', {
      as: jefe,
      query: { ...periodo, activo_id: torno },
    });
    // 300 h / 2 fallos = 150 h; 10 h / 2 = 5 h; 300 / 310 = 96,774… % → 96,77 %
    expect(data).toMatchObject({ mtbf: 150, mttr: 5, disponibilidad: 96.77 });
  });

  it('los operadores no ven los indicadores', async () => {
    const s = createTestServer();
    const op = await s.persona({ rol: 'operador' });
    expect((await s.request('GET', '/api/indicadores/resumen', { as: op })).status).toBe(403);
  });
});
