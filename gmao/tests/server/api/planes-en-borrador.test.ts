import { describe, expect, it } from 'vitest';
import { lunesDe } from '../../../apps/server/src/features/plan/domain/semana.ts';
import { sumarDias } from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';
import { createTestServer } from '../support/server.ts';

const lunes = sumarDias(lunesDe(new Date().toISOString().slice(0, 10)), 7);
const dia = (n: number) => sumarDias(lunes, n);

async function taller() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const ana = await s.persona({ rol: 'tecnico' });
  const luis = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-1' });
  const orden = async (mas: object = {}) =>
    (
      await s.api('POST', '/api/ordenes', {
        as: jefe,
        body: { activo_id: torno, titulo: 'Cambiar correas', tipo: 'mejora', horas_estimadas: 4, ...mas },
      })
    ).data.id;
  const crear = (body: object = {}, as = jefe) =>
    s.api('POST', '/api/plan/borradores', { as, body: { dia: dia(2), nombre: 'Uno', ...body } });
  const ver = async () => (await s.api('GET', '/api/plan/borradores', { as: jefe, query: { dia: lunes } })).data;
  const mover = (id: number, o: number, fecha_programada: string | null, asignado_id: number | null) =>
    s.api('PUT', '/api/plan/borradores/{id}/ordenes/{orden}', {
      ...{ as: jefe, params: { id, orden: o }, body: { fecha_programada, asignado_id } },
    });
  const publicar = (id: number, body: object = {}) =>
    s.request('POST', `/api/plan/borradores/${id}/publicar`, { as: jefe, body });
  const como = async (id: number) => {
    const o = (await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id } })).data;
    return [o.estado, o.fecha_programada, o.asignado_id];
  };
  return { s, jefe, ana, luis, torno, orden, crear, ver, mover, publicar, como };
}

describe('planes en borrador', () => {
  it('lo que se mueve en un borrador no cambia nada hasta llevarlo al plan, y entonces cambia todo a la vez', async () => {
    const { s, ana, luis, orden, crear, ver, mover, publicar, como } = await taller();
    const [a, b] = [await orden(), await orden({ asignado_id: ana.id, fecha_programada: dia(1) })];
    expect((await crear({}, ana)).status).toBe(403);
    const { id } = (await crear()).data;
    expect((await publicar(id)).status).toBe(409);
    expect((await mover(id, a, dia(8), ana.id)).status).toBe(400);
    expect((await mover(id, a, dia(0), ana.id)).status).toBe(200);
    expect((await mover(id, b, null, null)).status).toBe(200);
    expect(await como(a)).toEqual(['pendiente', null, null]);
    const v = await ver();
    expect([v.actual.puestas, v.borradores[0]!.medida.puestas]).toEqual([1, 1]);
    expect(v.borradores[0]!.cambios).toHaveLength(2);
    expect(await (await publicar(id)).json()).toEqual({ ordenes: 2 });
    expect(await como(a)).toEqual(['asignada', dia(0), ana.id]);
    expect(await como(b)).toEqual(['pendiente', null, null]);
    expect((await s.api('GET', '/api/notificaciones', { as: luis })).data.sin_leer).toBe(0);
    expect((await s.api('GET', '/api/notificaciones', { as: ana })).data.lista.map((n) => n.texto)).toContainEqual(
      expect.stringContaining('Ha cambiado tu trabajo de la semana'),
    );
    const { cambios } = (await s.api('GET', '/api/ordenes/{id}/fechas', { as: ana, params: { id: a } })).data;
    expect(cambios[0]).toMatchObject({ de: null, a: dia(0), a_persona: ana.nombre });
    expect((await publicar(id)).status).toBe(404);
    expect((await ver()).borradores).toEqual([]);
  });

  it('si alguien mueve una orden mientras tanto no se lleva ninguna, y una semana acordada pide motivo', async () => {
    const { s, jefe, ana, luis, orden, crear, ver, mover, publicar, como } = await taller();
    const [a, b] = [await orden(), await orden({ asignado_id: ana.id, fecha_programada: dia(1) })];
    const { id } = (await crear()).data;
    await mover(id, a, dia(0), ana.id);
    await mover(id, b, dia(2), luis.id);
    const deVerdad = (fecha_programada: string) =>
      s.request('PUT', `/api/ordenes/${b}/planificacion`, { as: jefe, body: { fecha_programada } });
    await deVerdad(dia(3));
    const r = await publicar(id);
    expect(r.status).toBe(409);
    expect(await r.text()).toContain(`la orden ${b}`);
    expect(await como(a)).toEqual(['pendiente', null, null]);
    expect((await ver()).borradores[0]!.cambios.map((x) => x.viejo)).toEqual([false, true]);
    await mover(id, b, dia(2), luis.id);
    await s.api('POST', '/api/plan/semana', { as: jefe, body: { dia: lunes } });
    expect((await publicar(id)).status).toBe(400);
    expect((await publicar(id, { motivo: 'GEN' })).status).toBe(200);
    expect(await como(b)).toEqual(['asignada', dia(2), luis.id]);
  });

  it('el reparto propuesto llena lo que falta, deja el hueco y no pone a quien no está habilitado', async () => {
    const { s, ana, torno, orden, crear, ver, como } = await taller();
    await s.db
      .prepare("INSERT INTO organizacion_ajustes (organizacion_id, clave, valor) VALUES (1, 'hueco_urgencias', '25')")
      .run();
    await s.db
      .prepare('INSERT INTO habilitaciones_maquina (activo_id, usuario_id) VALUES (?, ?)')
      .bind(torno, ana.id)
      .run();
    const ids = [await orden(), await orden(), await orden({ horas_estimadas: 7 })];
    const sin = await orden({ horas_estimadas: undefined });
    const { data } = await crear({ proponer: true });
    expect(data.sin_sitio.map((x) => [x.orden_id, x.motivo])).toEqual([
      [ids[2], 'larga'],
      [sin, 'horas'],
    ]);
    const v = await ver();
    expect(v.reserva).toBe(25);
    expect(v.borradores[0]!.cambios.map((x) => [x.orden_id, x.fecha_programada, x.asignado_id])).toEqual([
      [ids[0], dia(0), ana.id],
      [ids[1], dia(1), ana.id],
    ]);
    expect(await como(ids[0]!)).toEqual(['pendiente', null, null]);
  });
});
