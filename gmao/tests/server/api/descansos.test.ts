import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const dia = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const ana = await s.persona({ rol: 'tecnico' });
  const luis = await s.persona({ rol: 'tecnico' });
  const horas = (d: number, de: string, a: string) =>
    s.api('POST', '/api/turnos/cambios', {
      as: jefe,
      body: { usuario_id: ana.id, dia: dia(d), tramos: [{ de, a }] },
    });
  const ver = async () => (await s.api('GET', '/api/turnos/descansos', { as: jefe })).data;
  return { s, jefe, ana, luis, horas, ver };
}

describe('descansos y llamadas de guardia', () => {
  it('avisa del descanso corto con lo de la ley o con lo del convenio', async () => {
    const t = await taller();
    await t.horas(1, '14:00', '22:00');
    await t.horas(2, '08:00', '14:00');
    const cortos = async () => (await t.ver()).avisos.filter((x) => x.que === 'descanso' && x.dia === dia(2));
    expect(await cortos()).toMatchObject([{ persona_id: t.ana.id, horas: 10, limite: 12 }]);
    const poner = (as: typeof t.ana, b: object = {}) =>
      t.s.api('PUT', '/api/turnos/reglas', {
        as,
        body: { descanso_h: 10, dia_h: 9, semana_h: 40, descanso_semana_h: 36, fuente: 'Convenio', ...b },
      });
    expect((await poner(t.ana)).status).toBe(403);
    expect((await poner(t.jefe, { descanso_h: 30 })).status).toBe(400);
    expect((await poner(t.jefe)).status).toBe(200);
    expect(await cortos()).toEqual([]);
    expect((await t.ver()).reglas.fuente).toBe('Convenio');
  });

  it('quien está de guardia apunta cuándo le llamaron, y no dos veces a la misma hora', async () => {
    const t = await taller();
    await t.s.api('POST', '/api/turnos/guardias', {
      as: t.jefe,
      body: { usuario_id: t.ana.id, desde: dia(0), hasta: dia(3), tipo: 'localizable' },
    });
    const mia = async () => (await t.s.api('GET', '/api/turnos/mio', { as: t.ana })).data.guardias[0]!;
    const { id } = await mia();
    const llamada = (b: object = {}, as = t.ana) =>
      t.s.api('POST', '/api/turnos/guardias/{id}/llamadas', {
        ...{ as, params: { id } },
        body: { dia: dia(0), de: '23:00', a: '01:30', motivo: 'Compresor parado', ...b },
      });
    expect((await llamada({}, t.luis)).status).toBe(404);
    expect((await llamada({ dia: dia(1) })).status).toBe(400);
    expect((await llamada({ dia: dia(-1) })).status).toBe(400);
    expect((await llamada({ orden_id: 999 })).status).toBe(400);
    expect((await llamada()).status).toBe(201);
    expect((await llamada({ de: '22:00', a: '23:30' })).status).toBe(409);
    expect((await llamada({ de: '22:00', a: '23:00' }, t.jefe)).status).toBe(201);
    expect((await mia()).llamadas.map((x) => x.de)).toEqual(['23:00', '22:00']);
    const quitar = (as: typeof t.ana, l: number) =>
      t.s.api('DELETE', '/api/turnos/llamadas/{id}', { as, params: { id: l } });
    const [l] = (await t.ver()).llamadas;
    expect((await quitar(t.luis, l!.id)).status).toBe(404);
    expect((await quitar(t.ana, l!.id)).status).toBe(200);
    expect((await mia()).llamadas).toHaveLength(1);
  });
});
