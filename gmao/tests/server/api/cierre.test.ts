import { describe, expect, it } from 'vitest';
import { createTestServer, type PersonaDePrueba } from '../support/server.ts';

/**
 * Cierre de una organización: solo toca la que se cierra, la exportación necesita la autorización de arriba y no se
 * elimina hasta terminar el cierre, sin borrar la evidencia. Organización central (1) con dos plantas, Norte y Sur.
 */
async function preparar() {
  const s = createTestServer();
  const admin = await s.persona({ rol: 'administrador', nombre: 'Admin central' });
  const norte = await s.organizacion({ codigo: 'NORTE', nombre: 'Planta Norte' });
  const sur = await s.organizacion({ codigo: 'SUR', nombre: 'Planta Sur' });
  const adminNorte = await s.persona({ rol: 'administrador', organizacion_id: norte, nombre: 'Admin Norte' });
  const jefaNorte = await s.persona({ rol: 'responsable', organizacion_id: norte, nombre: 'Jefa Norte' });
  const jefeSur = await s.persona({ rol: 'responsable', organizacion_id: sur, nombre: 'Jefe Sur' });
  const tecnico = await s.persona({ rol: 'tecnico', nombre: 'Técnico central' });
  // El jefe de Sur también trabaja en Norte.
  await s.db
    .prepare("INSERT INTO relaciones (usuario_id, organizacion_id, rol) VALUES (?, ?, 'tecnico')")
    .bind(jefeSur.id, norte)
    .run();
  return { s, admin, norte, sur, adminNorte, jefaNorte, jefeSur, tecnico };
}
type S = Awaited<ReturnType<typeof preparar>>['s'];

const yo = (s: S, as: PersonaDePrueba) => s.request('GET', '/api/yo', { as });
const empezar = (s: S, as: PersonaDePrueba, id: number, dias = 0) =>
  s.request('POST', `/api/organizaciones/${id}/cierre`, {
    as,
    body: { motivo: 'Cierre de la planta', dias_conservacion: dias },
  });
const paso = (s: S, as: PersonaDePrueba, id: number, p: string) =>
  s.request('POST', `/api/organizaciones/${id}/cierre/${p}`, { as, body: {} });
const estado = (s: S, as: PersonaDePrueba, id: number, e: 'archivada' | 'eliminada' | 'activa') =>
  s.request('POST', `/api/organizaciones/${id}/estado`, { as, body: { estado: e, motivo: 'Cierre de la planta' } });
const leer = async (s: S, as: PersonaDePrueba, id: number) =>
  (await s.api('GET', '/api/organizaciones/{id}/cierre', { as, params: { id } })).data;
async function cuentaTecnica(s: S, as: PersonaDePrueba, responsable: PersonaDePrueba) {
  const r = await s.api('POST', '/api/cuentas-tecnicas', {
    as,
    body: { nombre: 'Lector', finalidad: 'Subir lecturas', rol: 'operador', responsable_id: responsable.id },
  });
  expect(r.status).toBe(201);
  return { headers: { authorization: `Bearer ${r.data.credencial}` } };
}

describe('cierre de una organización', () => {
  it('revoca accesos e integraciones solo de la que se cierra; quien es también de otra conserva lo suyo', async () => {
    const { s, admin, norte, sur, jefaNorte, jefeSur } = await preparar();
    const adminSur = await s.persona({ rol: 'administrador', organizacion_id: sur });
    const llaveNorte = await cuentaTecnica(
      s,
      await s.persona({ rol: 'administrador', organizacion_id: norte }),
      jefaNorte,
    );
    const llaveSur = await cuentaTecnica(s, adminSur, jefeSur);
    await s.db
      .prepare(
        `INSERT INTO invitaciones (organizacion_id, email, rol, codigo_hash, caduca, creada_por)
         VALUES (?, 'nueva@ejemplo.org', 'tecnico', 'x1', datetime('now', '+7 days'), ?)`,
      )
      .bind(norte, admin.id)
      .run();

    expect((await empezar(s, admin, norte)).status).toBe(201);
    const empezado = await leer(s, admin, norte);
    expect(empezado.estado).toBe('baja');
    // Jefa Norte, el admin de la cuenta técnica, Admin Norte, el jefe de Sur en Norte, la invitación: abiertos.
    expect(empezado.pasos[0]).toMatchObject({ clave: 'accesos', hecho: false });

    const r = await s.api('POST', '/api/organizaciones/{id}/cierre/revocar-accesos', {
      as: admin,
      params: { id: norte },
    });
    expect(r.data.revocados).toBeGreaterThan(0);
    expect((await yo(s, jefaNorte)).status).toBe(401);
    expect((await yo(s, jefeSur)).status).toBe(200);
    const relaciones = await s.db
      .prepare('SELECT organizacion_id, estado FROM relaciones WHERE usuario_id = ? ORDER BY organizacion_id')
      .bind(jefeSur.id)
      .all();
    expect(relaciones.results).toEqual([
      { organizacion_id: norte, estado: 'baja' },
      { organizacion_id: sur, estado: 'activa' },
    ]);
    expect(await s.db.prepare("SELECT estado FROM invitaciones WHERE codigo_hash = 'x1'").first('estado')).toBe(
      'revocada',
    );

    // Las integraciones de Norte siguen hasta que se paran; las de Sur, siempre.
    expect((await s.request('GET', '/api/yo', llaveNorte)).status).toBe(200);
    await paso(s, admin, norte, 'parar-integraciones');
    expect((await s.request('GET', '/api/yo', llaveNorte)).status).toBe(401);
    expect((await s.request('GET', '/api/yo', llaveSur)).status).toBe(200);
    expect((await yo(s, adminSur)).status).toBe(200);
    const final = await leer(s, admin, norte);
    expect(final.pasos.filter((p) => p.hecho).map((p) => p.clave)).toEqual([
      'accesos',
      'integraciones',
      'conservacion',
    ]);
  });

  it('no se empieza en la organización propia, ni con una de debajo en uso, ni sin administrarla', async () => {
    const { s, admin, norte, adminNorte, tecnico } = await preparar();
    expect((await empezar(s, admin, 1)).status).toBe(409);
    expect((await empezar(s, adminNorte, norte)).status).toBe(409);
    expect((await empezar(s, tecnico, norte)).status).toBe(404);
    await s.api('POST', '/api/organizaciones', {
      as: admin,
      body: { codigo: 'NORTE-B', nombre: 'Nave B', padre_id: norte },
    });
    const conHija = await empezar(s, admin, norte);
    expect(conHija.status).toBe(409);
    expect(((await conHija.json()) as { error: string }).error).toContain('Nave B');
    expect(await s.db.prepare('SELECT estado FROM organizaciones WHERE id = ?').bind(norte).first('estado')).toBe(
      'activa',
    );
  });

  it('la exportación la autoriza quien administra la de arriba y solo trae datos de la que se cierra', async () => {
    const { s, admin, norte, sur, adminNorte } = await preparar();
    await s.maquina({ codigo: 'N-1', organizacion_id: norte });
    await s.maquina({ codigo: 'S-1', organizacion_id: sur });
    await empezar(s, admin, norte);
    expect((await s.request('GET', `/api/organizaciones/${norte}/cierre/exportacion`, { as: admin })).status).toBe(403);
    const sinPermiso = await s.request('POST', `/api/organizaciones/${norte}/cierre/autorizar-exportacion`, {
      as: adminNorte,
      body: { motivo: 'Me la llevo' },
    });
    expect(sinPermiso.status).toBe(403);
    const sinMotivo = await s.request('POST', `/api/organizaciones/${norte}/cierre/autorizar-exportacion`, {
      as: admin,
      body: {},
    });
    expect(sinMotivo.status).toBe(400);
    await s.api('POST', '/api/organizaciones/{id}/cierre/autorizar-exportacion', {
      as: admin,
      params: { id: norte },
      body: { motivo: 'Lo pide el contrato de cierre' },
    });
    const e = await s.api('GET', '/api/organizaciones/{id}/cierre/exportacion', { as: admin, params: { id: norte } });
    const activos = e.data.tablas.find((t) => t.tabla === 'activos')!;
    expect(activos.completa).toBe(true);
    expect(activos.filas.map((f) => f.codigo)).toEqual(['N-1']);
    const c = await leer(s, admin, norte);
    expect(c.pasos.find((p) => p.clave === 'exportacion')!.hecho).toBe(true);
    expect(c.cierre).toMatchObject({ exportacion_autorizada_por: 'Admin central' });
  });

  it('no se elimina hasta terminar el cierre; al eliminar se conservan la auditoría y las máquinas', async () => {
    const { s, admin, norte } = await preparar();
    const maquina = await s.maquina({ codigo: 'N-1', organizacion_id: norte });
    await empezar(s, admin, norte);
    expect((await estado(s, admin, norte, 'archivada')).status).toBe(200);
    const pronto = await estado(s, admin, norte, 'eliminada');
    expect(pronto.status).toBe(409);
    expect(((await pronto.json()) as { error: string }).error).toContain('revocar los accesos');
    await paso(s, admin, norte, 'revocar-accesos');
    await paso(s, admin, norte, 'parar-integraciones');
    expect((await estado(s, admin, norte, 'eliminada')).status).toBe(200);
    const auditoria = await s.db
      .prepare("SELECT COUNT(*) AS n FROM auditoria WHERE organizacion_id = ? AND accion LIKE 'cierre.%'")
      .bind(norte)
      .first<number>('n');
    expect(auditoria).toBe(3);
    expect(await s.db.prepare('SELECT codigo FROM activos WHERE id = ?').bind(maquina).first('codigo')).toBe('N-1');
  });

  it('con días de conservación, no se elimina antes del plazo; reactivarla anula el cierre', async () => {
    const { s, admin, norte } = await preparar();
    await empezar(s, admin, norte, 30);
    await paso(s, admin, norte, 'revocar-accesos');
    await paso(s, admin, norte, 'parar-integraciones');
    await estado(s, admin, norte, 'archivada');
    const pronto = await estado(s, admin, norte, 'eliminada');
    expect(pronto.status).toBe(409);
    expect(((await pronto.json()) as { error: string }).error).toContain('plazo de conservación');
    expect((await estado(s, admin, norte, 'activa')).status).toBe(200);
    expect((await leer(s, admin, norte)).cierre).toBeNull();
    // Se puede volver a empezar.
    expect((await empezar(s, admin, norte)).status).toBe(201);
  });
});

describe('retención y bloqueos', () => {
  const retener = (s: S, as: PersonaDePrueba, id: number, body: Record<string, unknown>) =>
    s.request('POST', `/api/organizaciones/${id}/retencion`, {
      as,
      body: { motivo: 'Política de la empresa', ...body },
    });
  const bloquear = (s: S, as: PersonaDePrueba, id: number, body: Record<string, unknown> = {}) =>
    s.request('POST', `/api/organizaciones/${id}/bloqueos`, {
      as,
      body: { motivo: 'Investigación del accidente del 12/11', expediente: 'INV-7', ...body },
    });
  const cerrarTodo = async (s: S, as: PersonaDePrueba, id: number) => {
    await empezar(s, as, id);
    await paso(s, as, id, 'revocar-accesos');
    await paso(s, as, id, 'parar-integraciones');
    await estado(s, as, id, 'archivada');
  };

  it('un bloqueo por investigación impide eliminar, con su motivo en la respuesta y en la auditoría', async () => {
    const { s, admin, norte } = await preparar();
    await cerrarTodo(s, admin, norte);
    const b = await bloquear(s, admin, norte);
    expect(b.status).toBe(201);
    const { id } = (await b.json()) as { id: number };
    const intento = await estado(s, admin, norte, 'eliminada');
    expect(intento.status).toBe(409);
    expect(((await intento.json()) as { error: string }).error).toContain('expediente INV-7');
    expect(
      await s.db
        .prepare(
          "SELECT detalle FROM auditoria WHERE accion = 'organizacion.eliminar_bloqueado' AND organizacion_id = ?",
        )
        .bind(norte)
        .first<string>('detalle'),
    ).toContain('Investigación del accidente');
    // Nada se ha anonimizado.
    expect(await s.db.prepare('SELECT estado FROM organizaciones WHERE id = ?').bind(norte).first('estado')).toBe(
      'archivada',
    );
    const levantar = (motivo: string) =>
      s.request('POST', `/api/organizaciones/${norte}/bloqueos/${id}/levantar`, { as: admin, body: { motivo } });
    expect((await levantar('')).status).toBe(400);
    expect((await levantar('Investigación cerrada')).status).toBe(200);
    expect((await levantar('Otra vez')).status).toBe(404);
    expect((await estado(s, admin, norte, 'eliminada')).status).toBe(200);
  });

  it('un bloqueo del grupo alcanza a sus plantas; el de una planta no alcanza a otra', async () => {
    const { s, admin, norte, sur } = await preparar();
    await bloquear(s, admin, 1);
    await cerrarTodo(s, admin, norte);
    expect((await estado(s, admin, norte, 'eliminada')).status).toBe(409);
    const otra = await preparar();
    await bloquear(otra.s, otra.admin, otra.norte);
    await cerrarTodo(otra.s, otra.admin, otra.sur);
    expect((await estado(otra.s, otra.admin, otra.sur, 'eliminada')).status).toBe(200);
    expect(sur).toBeGreaterThan(0);
  });

  it('el cierre conserva al menos lo que pide la retención más larga', async () => {
    const { s, admin, norte } = await preparar();
    expect((await retener(s, admin, norte, { categoria: 'ordenes', dias: 1825 })).status).toBe(400);
    expect((await retener(s, admin, norte, { categoria: 'nada', dias: 10, base: 'x' })).status).toBe(400);
    expect(
      (await retener(s, admin, norte, { categoria: 'ordenes', dias: 1825, base: 'Contrato con el cliente' })).status,
    ).toBe(200);
    expect(
      (await retener(s, admin, norte, { categoria: 'auditoria', dias: 365, base: 'Decisión interna' })).status,
    ).toBe(200);
    const corto = await empezar(s, admin, norte, 30);
    expect(corto.status).toBe(400);
    expect(((await corto.json()) as { error: string }).error).toContain('1825 días');
    expect((await empezar(s, admin, norte, 1825)).status).toBe(201);
    const r = await s.api('GET', '/api/organizaciones/{id}/retencion', { as: admin, params: { id: norte } });
    expect(r.data.politicas.map((p) => [p.categoria, p.dias])).toEqual([
      ['auditoria', 365],
      ['ordenes', 1825],
    ]);
    // Quitarla pide que exista.
    expect((await retener(s, admin, norte, { categoria: 'personas', dias: null })).status).toBe(404);
    expect((await retener(s, admin, norte, { categoria: 'auditoria', dias: null })).status).toBe(200);
  });

  it('solo quien administra la organización ve y cambia su retención y sus bloqueos', async () => {
    const { s, norte, sur, adminNorte, jefaNorte } = await preparar();
    expect((await s.request('GET', `/api/organizaciones/${norte}/retencion`, { as: jefaNorte })).status).toBe(404);
    expect((await bloquear(s, jefaNorte, norte)).status).toBe(404);
    expect((await bloquear(s, adminNorte, sur)).status).toBe(404);
    expect((await bloquear(s, adminNorte, norte, { motivo: '' })).status).toBe(400);
    expect((await bloquear(s, adminNorte, norte, { categoria: 'nada' })).status).toBe(400);
    expect((await bloquear(s, adminNorte, norte, { categoria: 'documentos' })).status).toBe(201);
  });
});
