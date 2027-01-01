import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

/** Adelantar o retrasar una orden al planificar, sin tocar su prioridad. */
async function preparar() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable', nombre: 'Rosa' });
  const ana = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-1' });
  const orden = async (titulo: string, prioridad: number) =>
    (
      await s.api('POST', '/api/ordenes', {
        as: jefe,
        body: { activo_id: torno, titulo, tipo: 'mejora', prioridad, horas_estimadas: 2 },
      })
    ).data.id;
  const plan = async () => (await s.api('GET', '/api/plan', { as: jefe })).data.ordenes;
  const poner = (id: number, body: object, as = jefe) =>
    s.request('PUT', `/api/ordenes/${id}/prioridad-plan`, { as, body });
  return { s, jefe, ana, orden, plan, poner };
}

describe('prioridad para planificar', () => {
  it('la pone antes en el plan, con su motivo, y su prioridad no cambia', async () => {
    const { s, jefe, ana, orden, plan, poner } = await preparar();
    const [a, b] = [await orden('Correas', 2), await orden('Pintar', 4)];
    expect((await plan()).map((o) => o.id)).toEqual([a, b]);
    expect((await poner(b, { prioridad: 1 })).status).toBe(400);
    expect((await poner(b, { prioridad: 1, motivo: 'NOEXISTE' })).status).toBe(400);
    expect((await poner(b, { prioridad: 4, motivo: 'PRO' })).status).toBe(400);
    expect((await poner(b, { prioridad: 1, motivo: 'PRO' }, ana)).status).toBe(403);
    expect((await poner(b, { prioridad: 1, motivo: 'PRO', nota: 'Viene una visita' })).status).toBe(200);
    const despues = await plan();
    expect(despues.map((o) => o.id)).toEqual([b, a]);
    expect(despues[0]).toMatchObject({ prioridad: 4, plan_prioridad: 1, plan_motivo: 'Lo pide producción' });
    const ver = async () =>
      (await s.api('GET', '/api/ordenes/{id}/prioridad', { as: jefe, params: { id: b } })).data.planificar;
    expect(await ver()).toMatchObject({ prioridad: 1, nota: 'Viene una visita', usuario: 'Rosa' });
    // Sin prioridad, vuelve a su sitio.
    expect((await poner(b, { prioridad: null })).status).toBe(200);
    expect((await plan()).map((o) => o.id)).toEqual([a, b]);
    expect(await ver()).toBeNull();
    expect((await poner(b, { prioridad: null })).status).toBe(409);
  });

  it('lo que tiene peligro no se retrasa, y lo terminado ya no está en el plan', async () => {
    const { s, orden, poner } = await preparar();
    const a = await orden('Resguardo suelto', 2);
    await s.db.prepare('UPDATE ordenes SET riesgo = 1 WHERE id = ?').bind(a).run();
    expect((await poner(a, { prioridad: 4, motivo: 'ESP' })).status).toBe(409);
    expect((await poner(a, { prioridad: 1, motivo: 'SEG' })).status).toBe(200);
    await s.db.prepare("UPDATE ordenes SET estado = 'terminada' WHERE id = ?").bind(a).run();
    expect((await poner(a, { prioridad: null })).status).toBe(409);
  });
});
