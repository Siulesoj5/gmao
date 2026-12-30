import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

const dia = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const todos = (de: string, a: string) => Array.from({ length: 7 }, () => [{ de, a }]);

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const ana = await s.persona({ rol: 'tecnico' });
  const crear = async (semanas = [todos('06:00', '14:00')], as = jefe) =>
    s.api('POST', '/api/turnos', { as, body: { nombre: 'Mañanas', semanas, pausa_min: 30, festivos: false } });
  const poner = (turno_id: number | null, desde = dia(0), semana?: number) =>
    s.api('PUT', '/api/turnos/personas/{id}', {
      ...{ as: jefe, params: { id: ana.id } },
      body: { turno_id, desde, ...(semana ? { semana } : {}) },
    });
  const libres = async () =>
    (await s.api('GET', '/api/plan', { as: jefe, query: { desde: dia(0), hasta: dia(3) } })).data.personas.find(
      (p) => p.id === ana.id,
    )!.dias;
  const todo = async () => (await s.api('GET', '/api/turnos', { as: jefe })).data;
  return { s, jefe, ana, crear, poner, libres, todo };
}

describe('turnos, cambios y guardias', () => {
  it('el plan cuenta con las horas del turno, los cambios de un día y las ausencias', async () => {
    const t = await taller();
    const { data } = await t.crear();
    expect((await t.poner(data.id)).status).toBe(200);
    const cambio = await t.s.api('POST', '/api/turnos/cambios', {
      as: t.jefe,
      body: { usuario_id: t.ana.id, dia: dia(1), tramos: [] },
    });
    expect(cambio.status).toBe(201);
    await t.s.api('POST', '/api/ausencias', {
      as: t.jefe,
      body: { usuario_id: t.ana.id, desde: dia(2), hasta: dia(2) },
    });
    expect((await t.libres()).map((d) => [d.libres, d.motivo])).toEqual([
      [7.5, null],
      [0, 'libra'],
      [0, 'no_esta'],
      [7.5, null],
    ]);
    const mio = (await t.s.api('GET', '/api/turnos/mio', { as: t.ana })).data;
    expect(mio.dias).toHaveLength(14);
    expect(mio.dias[0]).toMatchObject({ dia: dia(0), tramos: [{ de: '06:00', a: '14:00' }] });
    const [x] = (await t.todo()).cambios;
    await t.s.api('DELETE', '/api/turnos/cambios/{id}', { as: t.jefe, params: { id: x!.id } });
    expect((await t.libres())[1]!.libres).toBe(7.5);
  });

  it('un turno nuevo empieza el día que se dice y el de antes acaba la víspera', async () => {
    const t = await taller();
    const a = (await t.crear()).data.id;
    const b = (await t.crear([todos('08:00', '12:00'), todos('14:00', '20:00')])).data.id;
    await t.poner(a);
    expect((await t.poner(b, dia(2), 3)).status).toBe(400);
    expect((await t.poner(b, dia(-1))).status).toBe(400);
    expect((await t.poner(b, dia(2), 2)).status).toBe(200);
    const horas = (await t.libres()).map((d) => d.horas);
    expect(horas.slice(0, 3)).toEqual([8, 8, 6]);
    // Alguien los tiene, así que no se quitan.
    expect((await t.s.api('DELETE', '/api/turnos/{id}', { as: t.jefe, params: { id: a } })).status).toBe(409);
    // Si se le quita una semana, sigue por la que queda.
    await t.s.api('PUT', '/api/turnos/{id}', {
      ...{ as: t.jefe, params: { id: b }, body: { nombre: 'Tardes', semanas: [todos('14:00', '19:00')] } },
    });
    expect((await t.libres())[2]!.horas).toBe(5);
    await t.poner(null);
    expect((await t.todo()).personas.find((p) => p.id === t.ana.id)!.turno_id).toBeNull();
    expect((await t.s.api('DELETE', '/api/turnos/{id}', { as: t.jefe, params: { id: a } })).status).toBe(200);
  });

  it('una guardia no se pisa con otra ni con una ausencia, y la persona se entera', async () => {
    const t = await taller();
    const guardia = (desde: string, hasta: string, as = t.jefe) =>
      t.s.api('POST', '/api/turnos/guardias', {
        ...{ as, body: { usuario_id: t.ana.id, desde, hasta, tipo: 'localizable' } },
      });
    await t.s.api('POST', '/api/ausencias', {
      as: t.jefe,
      body: { usuario_id: t.ana.id, desde: dia(9), hasta: dia(9) },
    });
    expect((await guardia(dia(1), dia(2), t.ana)).status).toBe(403);
    expect((await guardia(dia(1), dia(2))).status).toBe(201);
    expect((await guardia(dia(2), dia(3))).status).toBe(409);
    expect((await guardia(dia(8), dia(10))).status).toBe(409);
    expect((await t.s.api('GET', '/api/turnos/mio', { as: t.ana })).data).toMatchObject({
      ...{ dias: [], guardias: [{ desde: dia(1), hasta: dia(2) }] },
    });
    const textos = async () =>
      (
        await t.s.db
          .prepare("SELECT texto FROM notificaciones WHERE usuario_id = ? AND tipo = 'plan' ORDER BY id")
          .bind(t.ana.id)
          .all<{ texto: string }>()
      ).results.map((x) => x.texto);
    const [g] = (await t.todo()).guardias;
    await t.s.api('DELETE', '/api/turnos/guardias/{id}', { as: t.jefe, params: { id: g!.id } });
    expect(await textos()).toEqual([
      `Tienes guardia del ${dia(1)} al ${dia(2)}`,
      `Ya no tienes la guardia que empezaba el ${dia(1)}`,
    ]);
    expect((await t.crear(undefined, t.ana)).status).toBe(403);
  });
});
