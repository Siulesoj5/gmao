import { describe, expect, it } from 'vitest';
import { createTestServer } from '../support/server.ts';

async function taller() {
  const s = await createTestServer();
  const jefe = await s.persona({ rol: 'responsable' });
  const ana = await s.persona({ rol: 'tecnico' });
  const luis = await s.persona({ rol: 'tecnico' });
  const crear = async (b: object = {}) =>
    (
      await s.api('POST', '/api/documentos', {
        as: jefe,
        body: {
          codigo: 'PRO-1',
          titulo: 'Bloqueo',
          tipo: 'procedimiento',
          procedencia: 'interno',
          general: true,
          ...b,
        },
      })
    ).data.id;
  const ver = async (id: number, as = jefe) =>
    (await s.api('GET', '/api/documentos/{id}', { as, params: { id } })).data;
  const enviar = async (id: number, revisores?: number[], en_orden = false) => {
    await s.api('PUT', '/api/documentos/{id}/borrador', {
      as: jefe,
      params: { id },
      body: { cambios: 'x', contenido: 'Pasos', version: (await ver(id)).version },
    });
    return s.api('POST', '/api/documentos/{id}/enviar', {
      as: jefe,
      params: { id },
      body: { version: (await ver(id)).version, revisores, en_orden },
    });
  };
  const aprobar = async (id: number, caduca?: string) =>
    s.api('POST', '/api/documentos/{id}/aprobar', {
      as: jefe,
      params: { id },
      body: { version: (await ver(id)).version, caduca },
    });
  const responder = async (id: number, as: typeof ana, bien = true, comentario = '') => {
    const visto = (await ver(id)).revisiones[0]!.vistos.find((v) => v.usuario_id === as.id)!.id;
    return s.api('POST', '/api/documentos/{id}/vistos/{visto}', {
      as,
      params: { id, visto },
      body: { bien, comentario },
    });
  };
  const avisos = async (usuario: number) =>
    s.db
      .prepare("SELECT COUNT(*) AS n FROM notificaciones WHERE usuario_id = ? AND texto LIKE 'Te piden%'")
      .bind(usuario)
      .first<number>('n');
  return { s, jefe, ana, luis, crear, ver, enviar, aprobar, responder, avisos };
}

describe('el visto bueno de otras personas', () => {
  it('no se aprueba hasta que lo dan todos, y solo ven el borrador a quienes se pide', async () => {
    const { s, ana, luis, crear, ver, enviar, aprobar, responder } = await taller();
    const id = await crear();
    expect((await s.api('GET', '/api/documentos/{id}', { as: ana, params: { id } })).status).toBe(404);
    expect((await enviar(id, [ana.id])).status).toBe(200);
    const suyo = await ver(id, ana);
    expect([suyo.revisiones.length, suyo.mi_visto !== null]).toEqual([1, true]);
    expect((await s.api('GET', '/api/documentos', { as: ana })).data[0]!.por_mirar).toBe(true);
    expect((await s.api('GET', '/api/documentos/{id}', { as: luis, params: { id } })).status).toBe(404);
    expect((await aprobar(id)).status).toBe(409);
    expect((await responder(id, ana)).status).toBe(200);
    expect((await responder(id, ana)).status).toBe(409);
    expect((await aprobar(id)).status).toBe(200);
    expect((await ver(id, ana)).revisiones[0]!.vistos[0]!.dado).not.toBeNull();
  });

  it('uno detrás de otro: el segundo espera al primero', async () => {
    const { ana, luis, crear, enviar, responder, avisos } = await taller();
    const id = await crear();
    await enviar(id, [luis.id, ana.id], true);
    expect([await avisos(luis.id), await avisos(ana.id)]).toEqual([1, 0]);
    expect((await responder(id, ana)).status).toBe(409);
    expect((await responder(id, luis)).status).toBe(200);
    expect(await avisos(ana.id)).toBe(1);
    expect((await responder(id, ana)).status).toBe(200);
  });

  it('quien lo mira puede devolverlo, y al enviarlo otra vez se pide de nuevo', async () => {
    const { ana, luis, crear, ver, enviar, responder } = await taller();
    const id = await crear();
    await enviar(id, [ana.id, luis.id]);
    await responder(id, luis);
    expect((await responder(id, ana, false)).status).toBe(400);
    expect((await responder(id, ana, false, 'Falta el candado')).status).toBe(200);
    const d = await ver(id);
    expect([d.situacion, d.eventos[0]!.tipo, d.eventos[0]!.motivo]).toEqual([
      'borrador',
      'devuelta',
      'Falta el candado',
    ]);
    expect((await enviar(id, [ana.id, luis.id])).status).toBe(200);
    expect((await ver(id)).revisiones[0]!.vistos.map((v) => v.dado)).toEqual([null, null]);
  });

  it('quien aprueba puede seguir sin el de alguien, nadie da el de otro y nadie se lo pide a sí mismo', async () => {
    const { s, jefe, ana, luis, crear, ver, enviar, aprobar } = await taller();
    const id = await crear();
    expect((await enviar(id, [jefe.id])).status).toBe(400);
    await enviar(id, [ana.id]);
    const visto = (await ver(id)).revisiones[0]!.vistos[0]!.id;
    const params = { id, visto };
    const otro = await s.api('POST', '/api/documentos/{id}/vistos/{visto}', { as: jefe, params, body: { bien: true } });
    expect(otro.status).toBe(403);
    expect((await s.api('DELETE', '/api/documentos/{id}/vistos/{visto}', { as: luis, params })).status).toBe(403);
    expect((await s.api('DELETE', '/api/documentos/{id}/vistos/{visto}', { as: jefe, params })).status).toBe(200);
    expect((await ver(id)).eventos[0]!.tipo).toBe('sin_visto');
    expect((await aprobar(id)).status).toBe(200);
  });
});

describe('los documentos que no pueden faltar', () => {
  it('dice a qué máquinas les falta y a qué afecta cambiar uno', async () => {
    const { s, jefe, ana, crear, enviar, aprobar } = await taller();
    const torno = await s.maquina();
    const fresa = await s.maquina();
    const body = { tipo: 'manual', clase_id: null, solo_criticas: false } as const;
    expect((await s.api('POST', '/api/documentos/exigencias', { as: ana, body })).status).toBe(403);
    expect((await s.api('POST', '/api/documentos/exigencias', { as: jefe, body })).status).toBe(201);
    expect((await s.api('POST', '/api/documentos/exigencias', { as: jefe, body })).status).toBe(409);
    const faltan = async () =>
      (await s.api('GET', '/api/documentos/exigencias', { as: jefe })).data[0]!.faltan.map((m) => m.id).sort();
    expect(await faltan()).toEqual([torno, fresa].sort());
    const id = await crear({ codigo: 'MAN-1', tipo: 'manual', general: false, activos: [torno] });
    expect((await faltan()).length).toBe(2);
    await enviar(id);
    await aprobar(id);
    expect(await faltan()).toEqual([fresa]);
    const una = await s.api('GET', '/api/documentos/exigencias', { as: ana, query: { activo_id: torno } });
    expect([una.data[0]!.maquinas, una.data[0]!.faltan.length]).toEqual([1, 0]);
    const afecta = await s.api('GET', '/api/documentos/{id}/afecta', { as: jefe, params: { id } });
    expect(afecta.data).toEqual({ maquinas: 1, ordenes: 0, copias: 0, procesos: 0, normas: 0 });
  });

  it('al cambiar el código se guarda el de antes', async () => {
    const { s, jefe, crear, ver } = await taller();
    const id = await crear();
    const d = await ver(id);
    const b = {
      codigo: 'PRO-9',
      titulo: 'Bloqueo',
      tipo: 'procedimiento',
      procedencia: 'interno',
      general: true,
    } as const;
    await s.api('PUT', '/api/documentos/{id}', { as: jefe, params: { id }, body: { ...b, version: d.version } });
    expect((await ver(id)).codigos_antes).toBe('PRO-1');
    const r = await s.api('GET', '/api/documentos', { as: jefe });
    expect(r.data[0]!.codigos_antes).toBe('PRO-1');
  });
});
