import { describe, expect, it } from 'vitest';
import { createTestServer, type PersonaDePrueba } from '../support/server.ts';

async function taller() {
  const s = await createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const ana = await s.persona({ rol: 'operador' });
  const luis = await s.persona({ rol: 'operador' });
  const tec = await s.persona({ rol: 'tecnico' });
  const torno = await s.maquina({ codigo: 'TOR-1' });
  const avisar = async (as: PersonaDePrueba, mas: object = {}) =>
    (await s.api('POST', '/api/ordenes', { as, body: { activo_id: torno, titulo: 'Hace ruido', ...mas } })).data.id;
  const accion = (id: number, body: object, as = jefe) =>
    s.request('POST', `/api/ordenes/${id}/acciones`, { as, body });
  const ver = async (id: number, as: PersonaDePrueba) =>
    (await s.api('GET', '/api/ordenes/{id}/respuesta', { as, params: { id } })).data;
  const poner = (id: number, ruta: 'comprobacion' | 'recibir' | 'recuperar', as: PersonaDePrueba, body: object = {}) =>
    s.request('POST', `/api/ordenes/${id}/${ruta}`, { as, body });
  const estado = async (id: number) =>
    (await s.db.prepare('SELECT estado FROM ordenes WHERE id = ?').bind(id).first<{ estado: string }>())!.estado;
  const textos = async (p: PersonaDePrueba) =>
    (
      await s.db
        .prepare('SELECT texto FROM notificaciones WHERE usuario_id = ? ORDER BY id')
        .bind(p.id)
        .all<{ texto: string }>()
    ).results.map((x) => x.texto);
  const correctivo = async () => (await s.api('GET', '/api/correctivo', { as: jefe })).data;
  /** Como si el técnico la acabara de terminar. */
  const terminada = (id: number, como = 'terminada') =>
    s.db
      .prepare("UPDATE ordenes SET estado = ?, asignado_id = ?, fin = datetime('now') WHERE id = ?")
      .bind(como, tec.id, id)
      .run();
  return { s, jefe, ana, luis, tec, torno, avisar, accion, ver, poner, estado, textos, correctivo, terminada };
}

describe('por qué no sigue un aviso', () => {
  it('pide un motivo de la lista y lo ve quien avisó', async () => {
    const { ana, luis, avisar, accion, ver, s } = await taller();
    const id = await avisar(ana);
    expect((await accion(id, { accion: 'rechazar', comentario: 'Porque sí' })).status).toBe(400);
    expect((await accion(id, { accion: 'rechazar', motivo_rechazo: 'x', comentario: 'Porque sí' })).status).toBe(400);
    expect(
      (await accion(id, { accion: 'rechazar', motivo_rechazo: 'aclarado', comentario: 'Era el modo' })).status,
    ).toBe(200);
    expect(await ver(id, ana)).toMatchObject({
      rechazo: { motivo: 'aclarado', persona_id: null },
      puede_recuperar: false,
      puede_comprobar: false,
    });
    expect((await s.request('GET', `/api/ordenes/${id}/respuesta`, { as: luis })).status).toBe(404);
  });

  it('se pasa a otra área y consta hasta que esa persona lo recoge', async () => {
    const { ana, luis, avisar, accion, ver, poner, textos, correctivo } = await taller();
    const id = await avisar(ana);
    const pasar = { accion: 'rechazar', motivo_rechazo: 'otra_area', comentario: 'Es del programa' };
    expect((await accion(id, pasar)).status).toBe(400);
    expect((await accion(id, { ...pasar, area: 'Informática' })).status).toBe(400);
    expect((await accion(id, { ...pasar, area: 'Informática', persona_id: 9999 })).status).toBe(400);
    expect((await accion(id, { ...pasar, area: 'Informática', persona_id: luis.id })).status).toBe(200);
    expect((await textos(luis)).at(-1)).toContain('Informática');
    expect((await correctivo()).pasados).toMatchObject([{ id, area: 'Informática' }]);
    expect((await ver(id, luis)).puede_recibir).toBe(true);
    expect((await poner(id, 'recibir', ana)).status).toBe(403);
    expect((await poner(id, 'recibir', luis)).status).toBe(200);
    expect((await poner(id, 'recibir', luis)).status).toBe(409);
    expect((await correctivo()).pasados).toEqual([]);
    expect((await textos(ana)).at(-1)).toContain('se encarga');
  });

  it('quien avisó puede ser también quien lo recoge', async () => {
    const { ana, avisar, accion, poner } = await taller();
    const id = await avisar(ana);
    const pasar = { motivo_rechazo: 'otra_area', area: 'Almacén', persona_id: ana.id, comentario: 'Es tuyo' };
    expect((await accion(id, { accion: 'rechazar', ...pasar })).status).toBe(200);
    expect((await poner(id, 'recibir', ana)).status).toBe(200);
  });

  it('se puede volver a mirar, y solo si se había rechazado', async () => {
    const { s, jefe, ana, torno, avisar, accion, ver, poner, estado, textos } = await taller();
    const id = await avisar(ana, { maquina_parada: true });
    expect((await poner(id, 'recuperar', jefe, { comentario: 'x' })).status).toBe(409);
    await accion(id, { accion: 'rechazar', motivo_rechazo: 'error', comentario: 'No es esa' });
    expect((await poner(id, 'recuperar', ana, { comentario: 'x' })).status).toBe(403);
    expect((await poner(id, 'recuperar', jefe)).status).toBe(400);
    expect((await poner(id, 'recuperar', jefe, { comentario: 'Sí que era' })).status).toBe(200);
    expect(await estado(id)).toBe('aviso');
    expect((await ver(id, jefe)).rechazo).toBeNull();
    expect((await textos(ana)).at(-1)).toContain('Se vuelve a mirar');
    const m = await s.db.prepare('SELECT estado FROM activos WHERE id = ?').bind(torno).first();
    expect(m).toEqual({ estado: 'parada' });
  });
});

describe('si lo arreglado funciona', () => {
  it('lo dice quien avisó, no quien la reparó ni otra persona', async () => {
    const { ana, luis, tec, avisar, poner, ver, terminada } = await taller();
    const id = await avisar(ana);
    expect((await poner(id, 'comprobacion', ana, { funciona: true })).status).toBe(409);
    await terminada(id);
    expect((await poner(id, 'comprobacion', luis, { funciona: true })).status).toBe(404);
    expect((await poner(id, 'comprobacion', tec, { funciona: true })).status).toBe(403);
    expect((await poner(id, 'comprobacion', ana, { funciona: false })).status).toBe(400);
    expect((await poner(id, 'comprobacion', ana, { funciona: true })).status).toBe(201);
    expect((await ver(id, ana)).comprobaciones).toMatchObject([{ funciona: true, vale: true }]);
  });

  it('si sigue mal no se cierra sin explicarlo, y decir después que funciona lo arregla', async () => {
    const { jefe, ana, avisar, accion, poner, estado, textos, correctivo, terminada } = await taller();
    const id = await avisar(ana);
    await terminada(id);
    await poner(id, 'comprobacion', ana, { funciona: false, texto: 'Vibra igual' });
    expect((await textos(jefe)).at(-1)).toContain('Vibra igual');
    expect((await correctivo()).abiertas).toMatchObject([{ id, sigue_mal: true }]);
    expect((await accion(id, { accion: 'cerrar' })).status).toBe(409);
    await poner(id, 'comprobacion', ana, { funciona: true });
    expect((await correctivo()).abiertas).toMatchObject([{ id, sigue_mal: false }]);
    expect((await accion(id, { accion: 'cerrar' })).status).toBe(200);
    expect(await estado(id)).toBe('cerrada');
  });

  it('si ya estaba cerrada, abre un aviso que continúa el anterior', async () => {
    const { s, ana, avisar, poner, terminada } = await taller();
    const id = await avisar(ana);
    await terminada(id, 'cerrada');
    const r = await poner(id, 'comprobacion', ana, { funciona: false, texto: 'Vuelve el ruido' });
    expect(r.status).toBe(201);
    const { nueva } = await r.json<{ nueva: number }>();
    expect(await s.db.prepare('SELECT estado, tipo, sigue_a FROM ordenes WHERE id = ?').bind(nueva).first()).toEqual({
      ...{ estado: 'aviso', tipo: 'correctiva', sigue_a: id },
    });
    // Con ese aviso abierto no se repite.
    expect((await poner(id, 'comprobacion', ana, { funciona: false, texto: 'Otra vez' })).status).toBe(409);
  });

  it('al terminar se pregunta, y volver a repararla deja sin valor lo de antes', async () => {
    const { s, ana, tec, avisar, accion, ver, poner, textos, terminada } = await taller();
    const id = await avisar(ana);
    await terminada(id);
    await poner(id, 'comprobacion', ana, { funciona: false, texto: 'Igual' });
    await s.db.prepare("UPDATE ordenes SET estado = 'en_curso', fin = NULL WHERE id = ?").bind(id).run();
    const el = await s.db.prepare("SELECT id FROM tax_elementos WHERE codigo = 'ROD' LIMIT 1").first<{ id: number }>();
    const r = await accion(
      id,
      {
        ...{ accion: 'terminar', trabajo_realizado: 'Cambiado', horas_trabajo: 1, horas_parada: 0 },
        ...{ elemento_id: el!.id, modo: 'NOI', mecanismo: '2.6', causa: '3.4', deteccion: 'CO' },
        tipo_reparacion: 'SUS',
      },
      tec,
    );
    expect(r.status, await r.text()).toBe(200);
    expect((await textos(ana)).at(-1)).toContain('¿Funciona?');
    expect((await ver(id, ana)).comprobaciones).toMatchObject([{ funciona: false, vale: false }]);
  });
});
