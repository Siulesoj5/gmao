import { describe, expect, it } from 'vitest';
import { createTestServer, type PersonaDePrueba } from '../support/server.ts';

async function preparar() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador', nombre: 'Admin' });
  const tec = await s.persona({ rol: 'tecnico', nombre: 'Técnica' });
  const designar = (persona: number, designada = true, as = admin) =>
    s.api('PUT', '/api/organizaciones/{id}/emergencia/personas/{persona}', {
      as,
      params: { id: 1, persona },
      body: { designada },
    });
  const activar = (as: PersonaDePrueba, horas?: number) =>
    s.api('POST', '/api/emergencia', { as, body: { motivo: 'Avería sin nadie que administre', horas } });
  const permisos = async (as: PersonaDePrueba) => (await s.api('GET', '/api/yo', { as })).data.permisos;
  const acabar = () =>
    s.db.prepare("UPDATE accesos_emergencia SET hasta = datetime('now', '-1 minute') WHERE revisado IS NULL").run();
  return { s, admin, tec, designar, activar, permisos, acabar };
}

async function activada() {
  const p = await preparar();
  await p.designar(p.tec.id);
  await p.s.conSegundoFactor(p.tec.id);
  const r = await p.activar(p.tec);
  expect(r.status).toBe(201);
  return { ...p, id: r.data.id };
}

describe('acceso de emergencia', () => {
  it('solo lo activa quien está designado, y para eso tiene que usar el segundo factor', async () => {
    const { s, tec, designar, activar } = await preparar();
    expect((await activar(tec)).status).toBe(403);
    expect((await designar(tec.id)).status).toBe(200);
    expect((await s.api('GET', '/api/yo', { as: tec })).data.segundo_factor).toBe('por_configurar');
    expect((await activar(tec)).status).toBe(403);
    await s.conSegundoFactor(tec.id);
    expect((await activar(tec)).status).toBe(201);
  });

  it('pide haber confirmado la identidad hace poco', async () => {
    const { s, tec, designar, activar } = await preparar();
    await designar(tec.id);
    await s.conSegundoFactor(tec.id);
    await s.db.prepare("UPDATE sesiones SET verificada = datetime('now', '-11 minutes')").run();
    expect((await activar(tec)).status).toBe(428);
  });

  it('da el trabajo de la organización, pero no las cuentas, la configuración, lo común ni la auditoría', async () => {
    const { tec, s, permisos, designar } = await activada();
    const p = await permisos(tec);
    expect(p).toEqual(expect.arrayContaining(['ordenes.planificar', 'compras.aprobar', 'almacen.gestionar']));
    for (const no of [
      'usuarios.gestionar',
      'organizaciones.gestionar',
      'auditoria.ver',
      'ajustes.gestionar',
      'catalogos.gestionar',
      'derechos.gestionar',
    ] as const)
      expect(p).not.toContain(no);
    const otra = await s.persona();
    expect((await designar(otra.id, true, tec)).status).toBe(404);
    const delegables = await s.api('GET', '/api/delegaciones/delegables', { as: tec });
    expect(delegables.data).not.toContain('compras.aprobar');
  });

  it('dura 4 horas como mucho y se acaba solo', async () => {
    const { s, tec, permisos, acabar } = await activada();
    const horas = await s.db
      .prepare('SELECT ROUND((julianday(hasta) - julianday(desde)) * 24, 2) AS h FROM accesos_emergencia')
      .first('h');
    expect(horas).toBe(4);
    await acabar();
    expect(await permisos(tec)).not.toContain('compras.aprobar');
    const otra = await preparar();
    await otra.designar(otra.tec.id);
    await otra.s.conSegundoFactor(otra.tec.id);
    expect((await otra.activar(otra.tec, 5)).status).toBe(400);
  });

  it('avisa a quien administra y apunta en la auditoría lo que se cambia', async () => {
    const { s, admin, tec } = await activada();
    const avisos = await s.db
      .prepare("SELECT texto FROM notificaciones WHERE usuario_id = ? AND texto LIKE '%emergencia%'")
      .bind(admin.id)
      .all();
    expect(avisos.results).toHaveLength(1);
    const torno = await s.maquina();
    const orden = await s.api('POST', '/api/ordenes', {
      as: tec,
      body: { activo_id: torno, titulo: 'Fuga', tipo: 'correctiva', prioridad: 1 },
    });
    expect(orden.status).toBe(201);
    const { results } = await s.db
      .prepare("SELECT accion, detalle FROM auditoria WHERE accion LIKE 'emergencia.%' ORDER BY id")
      .all<{ accion: string; detalle: string }>();
    expect(results.map((r) => r.accion)).toEqual(['emergencia.designada', 'emergencia.activada', 'emergencia.uso']);
    expect(results[2]!.detalle).toBe('POST /api/ordenes');
  });

  it('lo revisa otra persona cuando ha terminado, y hasta entonces no se activa otro', async () => {
    const { s, admin, tec, id, activar } = await activada();
    const revisar = (as: PersonaDePrueba) =>
      s.api('POST', '/api/emergencia/{id}/revisar', {
        as,
        params: { id },
        body: { justificado: true, nota: 'Revisadas las órdenes' },
      });
    expect((await revisar(admin)).status).toBe(409);
    expect((await s.api('POST', '/api/emergencia/{id}/terminar', { as: tec, params: { id } })).status).toBe(200);
    expect((await activar(tec)).status).toBe(409);
    expect((await revisar(tec)).status).toBe(404);
    expect((await revisar(admin)).status).toBe(200);
    expect((await revisar(admin)).status).toBe(409);
    const panel = await s.api('GET', '/api/organizaciones/{id}/emergencia', { as: admin, params: { id: 1 } });
    expect(panel.data.accesos[0]).toMatchObject({ estado: 'revisado', justificado: true, revisado_por: 'Admin' });
    expect((await activar(tec)).status).toBe(201);
  });

  it('quien lo usó no lo revisa aunque después administre', async () => {
    const { s, tec, id, acabar } = await activada();
    await acabar();
    await s.db
      .prepare(
        "INSERT INTO administradores (usuario_id, organizacion_id, permisos) VALUES (?, 1, 'organizaciones.gestionar')",
      )
      .bind(tec.id)
      .run();
    const r = await s.api('POST', '/api/emergencia/{id}/revisar', {
      as: tec,
      params: { id },
      body: { justificado: true, nota: 'Yo mismo' },
    });
    expect(r.status).toBe(403);
  });

  it('quitar la designación lo termina al momento', async () => {
    const { tec, designar, permisos } = await activada();
    await designar(tec.id, false);
    expect(await permisos(tec)).not.toContain('compras.aprobar');
  });

  it('no vale en otra organización, y nadie se designa a sí mismo ni a alguien de fuera', async () => {
    const { s, admin, tec, designar } = await activada();
    const sur = await s.organizacion({ codigo: 'SUR', nombre: 'Planta Sur' });
    const deSur = await s.persona({ rol: 'tecnico', organizacion_id: sur });
    expect((await designar(deSur.id)).status).toBe(400);
    expect((await designar(admin.id)).status).toBe(400);
    const { headers } = await s.request('PUT', '/api/organizacion-activa', {
      as: tec,
      body: { organizacion_id: sur },
    });
    const cookie = `${tec.cookie}; ${headers.get('set-cookie')!.split(';')[0]}`;
    const yo = await s.api('GET', '/api/yo', { cookie });
    expect(yo.data.organizacion?.id).toBe(sur);
    expect(yo.data.permisos).not.toContain('compras.aprobar');
  });
});
