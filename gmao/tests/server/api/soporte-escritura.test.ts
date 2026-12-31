import { describe, expect, it } from 'vitest';
import { createTestServer, type PersonaDePrueba } from '../support/server.ts';

async function preparar() {
  const s = createTestServer();
  const norte = await s.organizacion({ codigo: 'NORTE', nombre: 'Planta Norte' });
  const adminNorte = await s.persona({ rol: 'administrador', organizacion_id: norte, nombre: 'Admin Norte' });
  const otroAdmin = await s.persona({ rol: 'administrador', organizacion_id: norte, nombre: 'Otra admin' });
  const torno = await s.maquina({ codigo: 'TOR-N', organizacion_id: norte });
  const soporte = await s.persona({ rol: 'soporte', nombre: 'Soporte' });
  return { s, norte, adminNorte, otroAdmin, torno, soporte };
}
type S = Awaited<ReturnType<typeof preparar>>['s'];

const pedir = (s: S, soporte: PersonaDePrueba, escritura?: string[]) =>
  s.request('POST', '/api/soporte/solicitudes', {
    as: soporte,
    body: {
      codigo: 'NORTE',
      motivo: 'Incidencia 7: una orden mal cerrada',
      horas: 2,
      ...(escritura ? { escritura } : {}),
    },
  });
const resolver = (s: S, as: PersonaDePrueba, id: number, body: Record<string, unknown>) =>
  s.request('POST', `/api/soporte/solicitudes/${String(id)}/resolver`, { as, body });
const avisar = (s: S, as: PersonaDePrueba, activo_id: number) =>
  s.request('POST', '/api/ordenes', {
    as,
    body: { activo_id, titulo: 'Ruido raro', tipo: 'correctiva', prioridad: 2 },
  });

describe('soporte que cambia datos, solo con autorización expresa', () => {
  it('por defecto solo mira, aunque pida escribir: la escritura se autoriza aparte', async () => {
    const { s, adminNorte, torno, soporte } = await preparar();
    const sol = (await (await pedir(s, soporte, ['ordenes.avisar'])).json()) as { id: number };
    // Autorizar sin decir la escritura es autorizar a mirar.
    expect((await resolver(s, adminNorte, sol.id, { decision: 'autorizar' })).status).toBe(200);
    const yo = await s.api('GET', '/api/yo', { as: soporte });
    expect(yo.data.organizacion?.solo_lectura).toBe(true);
    expect(yo.data.permisos).not.toContain('ordenes.avisar');
    const r = await avisar(s, soporte, torno);
    expect(r.status).toBe(403);
    expect(((await r.json()) as { error: string }).error).toBe('Con el acceso de soporte solo se puede mirar');
    const [fila] = (await s.api('GET', '/api/soporte/solicitudes', { as: adminNorte })).data;
    expect(fila).toMatchObject({ escritura_pedida: ['ordenes.avisar'], escritura: [] });
  });

  it('con escritura autorizada cambia solo lo autorizado, queda en la auditoría y se pierde al revocar', async () => {
    const { s, adminNorte, otroAdmin, torno, soporte } = await preparar();
    const sol = (await (await pedir(s, soporte, ['ordenes.avisar', 'activos.editar'])).json()) as { id: number };
    // Solo se autoriza de lo que se pidió.
    expect(
      (await resolver(s, adminNorte, sol.id, { decision: 'autorizar', escritura: ['ordenes.planificar'] })).status,
    ).toBe(400);
    const ok = await resolver(s, adminNorte, sol.id, { decision: 'autorizar', escritura: ['ordenes.avisar'] });
    expect(ok.status).toBe(200);

    const yo = await s.api('GET', '/api/yo', { as: soporte });
    expect(yo.data.organizacion?.solo_lectura).toBe(false);
    expect(yo.data.permisos).toContain('ordenes.avisar');
    expect(yo.data.permisos).not.toContain('activos.editar');
    expect((await avisar(s, soporte, torno)).status).toBe(201);
    // Lo pedido y no autorizado sigue cerrado.
    const editar = await s.request('PUT', `/api/activos/${String(torno)}`, { as: soporte, body: { nombre: 'Otro' } });
    expect(editar.status).toBe(403);

    const escrituras = await s.db
      .prepare("SELECT detalle, usuario_id FROM auditoria WHERE accion = 'soporte.escritura' ORDER BY id")
      .all<{ detalle: string; usuario_id: number }>();
    expect(escrituras.results).toContainEqual({ detalle: 'POST /api/ordenes', usuario_id: soporte.id });
    const autorizacion = await s.db
      .prepare("SELECT detalle FROM auditoria WHERE accion = 'soporte.autorizado'")
      .first<string>('detalle');
    expect(autorizacion).toMatch(/, puede cambiar \(ordenes\.avisar\)$/);
    // Lo saben los demás administradores, no solo quien lo autoriza.
    const avisos = (
      await s.db
        .prepare('SELECT texto FROM notificaciones WHERE usuario_id = ?')
        .bind(otroAdmin.id)
        .all<{ texto: string }>()
    ).results.map((n) => n.texto);
    expect(avisos).toContain('Admin Norte ha autorizado al soporte a cambiar datos durante 2 h');

    expect((await resolver(s, adminNorte, sol.id, { decision: 'revocar' })).status).toBe(200);
    expect((await avisar(s, soporte, torno)).status).toBe(403);
    expect((await s.api('GET', '/api/yo', { as: soporte })).data.organizacion).toBeNull();
  });

  it('nunca puede dar acceso a otros, cambiar la organización ni ver la auditoría, ni pedirlo', async () => {
    const { s, adminNorte, soporte } = await preparar();
    for (const p of ['usuarios.gestionar', 'organizaciones.gestionar', 'auditoria.ver', 'catalogos.gestionar']) {
      expect((await pedir(s, soporte, [p])).status).toBe(400);
    }
    expect((await pedir(s, soporte, ['no.existe'])).status).toBe(400);
    // Y aunque la base tuviera guardado algo así, el servidor no lo concede.
    const sol = (await (await pedir(s, soporte, ['ordenes.avisar'])).json()) as { id: number };
    await resolver(s, adminNorte, sol.id, { decision: 'autorizar', escritura: ['ordenes.avisar'] });
    await s.db
      .prepare(
        `UPDATE accesos_soporte SET escritura = '["ordenes.avisar","usuarios.gestionar","auditoria.ver"]' WHERE id = ?`,
      )
      .bind(sol.id)
      .run();
    const yo = await s.api('GET', '/api/yo', { as: soporte });
    expect(yo.data.permisos).not.toContain('usuarios.gestionar');
    expect(yo.data.permisos).not.toContain('auditoria.ver');
    // Quien pide no se autoriza a sí mismo la escritura.
    const otra = (await (await pedir(s, soporte, ['ordenes.avisar'])).json()) as { id: number };
    expect((await resolver(s, soporte, otra.id, { decision: 'autorizar', escritura: ['ordenes.avisar'] })).status).toBe(
      403,
    );
    // La escritura no se cuela al denegar.
    expect(
      (await resolver(s, adminNorte, otra.id, { decision: 'denegar', escritura: ['ordenes.avisar'] })).status,
    ).toBe(400);
  });
});
