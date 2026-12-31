import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function escenario() {
  const s = createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const tecnico = await s.persona({ rol: 'tecnico' });
  const operador = await s.persona({ rol: 'operador' });
  const torno = await s.maquina({ codigo: 'TOR-01', clase: 'TOR' });
  const { data } = await s.api('POST', '/api/ordenes', {
    as: operador,
    body: { activo_id: torno, titulo: 'No arranca', maquina_parada: true },
  });
  const params = { id: data.id };
  const accion = (as: typeof jefe, body: Record<string, unknown>) =>
    s.api('POST', '/api/ordenes/{id}/acciones', { as, params, body: body as never });
  const deshacer = (as: typeof jefe) => s.api('POST', '/api/ordenes/{id}/deshacer', { as, params });
  const orden = async () => (await s.api('GET', '/api/ordenes/{id}', { as: jefe, params })).data;
  const maquina = async () =>
    (await s.api('GET', '/api/activos/{id}', { as: jefe, params: { id: torno } })).data.estado;
  return { s, jefe, tecnico, accion, deshacer, orden, maquina, params };
}

describe('deshacer el cambio de estado de una orden', () => {
  it('un aviso rechazado vuelve a «aviso» y su máquina, a «parada»; queda en el historial', async () => {
    const { jefe, accion, deshacer, orden, maquina } = await escenario();
    expect(await maquina()).toBe('parada');
    await accion(jefe, { accion: 'rechazar', motivo_rechazo: 'no_es_averia', comentario: 'No es una avería' });
    expect(await maquina()).toBe('servicio');
    expect((await deshacer(jefe)).data).toEqual({ ok: true, estado: 'aviso' });
    expect(await maquina()).toBe('parada');
    const o = await orden();
    expect(o.estado).toBe('aviso');
    expect(o.historial.at(-1)).toMatchObject({ de: 'cancelada', a: 'aviso', comentario: 'Cambio deshecho' });
  });

  it('una asignación deshecha deja la orden sin persona y retira su notificación sin leer', async () => {
    const { s, jefe, tecnico, accion, deshacer, orden } = await escenario();
    const avisos = async () =>
      (await s.db
        .prepare("SELECT COUNT(*) AS n FROM notificaciones WHERE usuario_id = ? AND tipo = 'asignada'")
        .bind(tecnico.id)
        .first<{ n: number }>())!.n;
    await accion(jefe, { accion: 'aprobar' });
    await accion(jefe, { accion: 'asignar', asignado_id: tecnico.id });
    expect(await avisos()).toBe(1);
    expect((await deshacer(jefe)).data.estado).toBe('pendiente');
    expect((await orden()).asignado_id).toBeNull();
    expect(await avisos()).toBe(0);
    // Deshacer no se encadena: lo anterior ya no es el último cambio.
    expect((await deshacer(jefe)).status).toBe(409);
  });

  it('empezar por error borra la hora de inicio', async () => {
    const { jefe, tecnico, accion, deshacer, orden } = await escenario();
    await accion(jefe, { accion: 'aprobar', asignado_id: tecnico.id });
    await accion(tecnico, { accion: 'iniciar' });
    expect((await orden()).inicio).not.toBeNull();
    expect((await deshacer(tecnico)).data.estado).toBe('asignada');
    expect(await orden()).toMatchObject({ inicio: null, asignado_id: tecnico.id });
  });

  it('solo quien hizo el cambio, y en los dos minutos siguientes', async () => {
    const { s, jefe, accion, deshacer, orden, params } = await escenario();
    const otro = await s.persona({ rol: 'responsable' });
    await accion(jefe, { accion: 'aprobar' });
    expect((await deshacer(otro)).status).toBe(403);
    await s.db
      .prepare("UPDATE ordenes_historial SET creado = datetime('now', '-3 minutes') WHERE orden_id = ?")
      .bind(params.id)
      .run();
    expect((await deshacer(jefe)).status).toBe(409);
    expect((await orden()).estado).toBe('pendiente');
  });

  it('un aviso recién creado no tiene nada que deshacer', async () => {
    const { jefe, deshacer } = await escenario();
    expect((await deshacer(jefe)).status).toBe(409);
  });
});
