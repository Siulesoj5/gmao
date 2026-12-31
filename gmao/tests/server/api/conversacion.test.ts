import { describe, expect, it } from 'vitest';
import { createTestServer, type PersonaDePrueba } from '../support/server.ts';

async function taller() {
  const s = await createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const ana = await s.persona({ rol: 'operador' });
  const luis = await s.persona({ rol: 'operador' });
  const torno = await s.maquina({ codigo: 'TOR-1' });
  const avisar = async (as: PersonaDePrueba, mas: object = {}, activo_id = torno) =>
    (await s.api('POST', '/api/ordenes', { as, body: { activo_id, titulo: 'Hace ruido', ...mas } })).data.id;
  const ver = async (id: number, as = jefe) =>
    (await s.api('GET', '/api/ordenes/{id}/conversacion', { as, params: { id } })).data;
  const decir = (id: number, as: PersonaDePrueba, texto: string, tipo?: 'mensaje' | 'pregunta' | 'nota') =>
    s.api('POST', '/api/ordenes/{id}/mensajes', { as, params: { id }, body: { texto, ...(tipo ? { tipo } : {}) } });
  const unir = (id: number, orden_id: number, as = jefe) =>
    s.api('POST', '/api/ordenes/{id}/unir', { as, params: { id }, body: { orden_id } });
  const accion = (id: number, body: object, as = jefe) =>
    s.request('POST', `/api/ordenes/${id}/acciones`, { as, body });
  const avisosDe = async (p: PersonaDePrueba) =>
    (
      await s.db
        .prepare("SELECT texto, enlace FROM notificaciones WHERE usuario_id = ? AND tipo = 'conversacion' ORDER BY id")
        .bind(p.id)
        .all<{ texto: string; enlace: string }>()
    ).results;
  return { s, jefe, ana, luis, torno, avisar, ver, decir, unir, accion, avisosDe };
}

describe('hablar con quien avisa', () => {
  it('guarda cómo vio la máquina y desde cuándo, sin inventarse la fecha', async () => {
    const { s, ana, torno, avisar, ver } = await taller();
    const id = await avisar(ana, { estado_observado: 'a_ratos', detectada: '2026-01-15' });
    expect(await ver(id)).toMatchObject({ estado_observado: 'a_ratos', detectada: '2026-01-15' });
    expect(await ver(await avisar(ana))).toMatchObject({ estado_observado: '', detectada: null });
    const mal = await s.request('POST', '/api/ordenes', {
      as: ana,
      body: { activo_id: torno, titulo: 'x', detectada: '2999-01-01' },
    });
    expect(mal.status).toBe(400);
  });

  it('se le pregunta, contesta y no ve las notas internas ni los avisos ajenos', async () => {
    const { ana, luis, jefe, avisar, ver, decir, avisosDe } = await taller();
    const id = await avisar(ana);
    expect((await decir(id, luis, 'Hola')).status).toBe(404);
    expect((await decir(id, ana, 'Hola', 'nota')).status).toBe(403);
    expect((await decir(id, ana, 'Hola', 'pregunta')).status).toBe(409);
    expect((await decir(id, jefe, 'Mirar el husillo', 'nota')).status).toBe(200);
    expect(await avisosDe(ana)).toEqual([]);
    expect((await decir(id, jefe, '¿En qué marcha?', 'pregunta')).status).toBe(200);
    expect((await ver(id)).espera_respuesta).not.toBeNull();
    expect((await avisosDe(ana))[0]!.texto).toContain('¿En qué marcha?');
    expect((await decir(id, ana, 'En la tercera')).status).toBe(200);
    expect((await avisosDe(jefe)).at(-1)!.texto).toContain('En la tercera');
    const suyo = await ver(id, ana);
    expect(suyo).toMatchObject({ espera_respuesta: null, puede_anotar: false, puede_preguntar: false });
    expect(suyo.mensajes.map((m) => m.tipo)).toEqual(['pregunta', 'mensaje']);
    expect((await ver(id)).mensajes).toHaveLength(3);
  });

  it('rechazar pide explicarlo y se le dice a quien avisó', async () => {
    const { ana, avisar, accion, avisosDe } = await taller();
    const id = await avisar(ana);
    expect((await accion(id, { accion: 'rechazar' })).status).toBe(400);
    expect(
      (await accion(id, { accion: 'rechazar', motivo_rechazo: 'no_es_averia', comentario: 'Es normal en frío' }))
        .status,
    ).toBe(200);
    expect((await avisosDe(ana))[0]!.texto).toContain('Es normal en frío');
  });
});

describe('avisos repetidos', () => {
  it('se unen sin perderse, la que sigue se queda con lo más grave y se avisa a todos al cerrar', async () => {
    const { s, jefe, ana, luis, torno, avisar, ver, unir, avisosDe } = await taller();
    const primera = await avisar(ana, { prioridad: 3 });
    const segunda = await avisar(luis, { maquina_parada: true });
    expect((await unir(segunda, segunda)).status).toBe(400);
    expect((await unir(segunda, primera, luis)).status).toBe(403);
    expect((await unir(segunda, primera)).status).toBe(200);
    expect((await unir(segunda, primera)).status).toBe(409);
    expect((await unir(primera, segunda)).status).toBe(409);
    const o = (await s.api('GET', '/api/ordenes/{id}', { as: jefe, params: { id: primera } })).data;
    expect(o).toMatchObject({ prioridad: 1, maquina_parada: 1, estado: 'aviso' });
    const estado = await s.db.prepare('SELECT estado FROM activos WHERE id = ?').bind(torno).first();
    expect(estado).toEqual({ estado: 'parada' });
    expect((await ver(primera)).unidas.map((x) => x.id)).toEqual([segunda]);
    expect((await ver(primera, ana)).unidas).toEqual([]);
    expect(await ver(segunda)).toMatchObject({ duplicada_de: primera });
    expect((await avisosDe(luis))[0]!.texto).toContain('ya estaba avisado');

    await s.db.prepare("UPDATE ordenes SET estado = 'terminada' WHERE id = ?").bind(primera).run();
    await s.api('POST', '/api/ordenes/{id}/acciones', {
      as: jefe,
      params: { id: primera },
      body: { accion: 'cerrar' },
    });
    expect((await avisosDe(ana)).at(-1)).toMatchObject({ enlace: `/ordenes/${primera}` });
    expect((await avisosDe(luis)).at(-1)).toMatchObject({
      enlace: `/ordenes/${segunda}`,
      texto: expect.stringContaining('Arreglado'),
    });
  });

  it('al unir una que ya tenía otras, todas pasan a la misma', async () => {
    const { s, ana, luis, avisar, ver, unir } = await taller();
    const [a, b, d] = [await avisar(ana), await avisar(luis), await avisar(ana)];
    await unir(d, b);
    await unir(b, a);
    expect((await ver(a)).unidas.map((x) => x.id)).toEqual([b, d]);
    const otra = await s.maquina();
    const e = await avisar(ana, {}, otra);
    expect((await unir(e, a)).status).toBe(409);
  });
});
