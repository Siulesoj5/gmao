import { describe, expect, it } from 'vitest';
import { cookieFrom, createTestServer, GOOD_PASSWORD, type PersonaDePrueba } from '../support/server.ts';

/**
 * Identidad: la persona, su relación con cada organización (rol, vigencia y ficha profesional propios) y su cuenta.
 * Invitaciones, tipologías, estados de la cuenta, personal externo temporal, cuentas técnicas, preferencias,
 * delegaciones temporales y baja controlada. Cada bloque comprueba también lo que no se tiene que poder hacer.
 *
 * Dos plantas hermanas que cuelgan de la organización central (1), cada una con su administrador.
 */
async function preparar() {
  const s = createTestServer();
  const norte = await s.organizacion({ codigo: 'NORTE', nombre: 'Planta Norte' });
  const sur = await s.organizacion({ codigo: 'SUR', nombre: 'Planta Sur' });
  const adminNorte = await s.persona({ rol: 'administrador', organizacion_id: norte, nombre: 'Admin Norte' });
  const adminSur = await s.persona({ rol: 'administrador', organizacion_id: sur, nombre: 'Admin Sur' });
  const tornoNorte = await s.maquina({ codigo: 'TOR-N', organizacion_id: norte });
  const tornoSur = await s.maquina({ codigo: 'TOR-S', organizacion_id: sur });
  return { s, norte, sur, adminNorte, adminSur, tornoNorte, tornoSur };
}
type S = Awaited<ReturnType<typeof preparar>>['s'];

/** Cambia de organización y devuelve la cookie con la que seguir trabajando allí. */
async function entrarEn(s: S, p: PersonaDePrueba, organizacion_id: number): Promise<string> {
  const res = await s.request('PUT', '/api/organizacion-activa', { as: p, body: { organizacion_id } });
  expect(res.status).toBe(200);
  return `${p.cookie}; ${cookieFrom(res, 'gmao_organizacion')}`;
}

/** Invita a `email` a la organización de `admin` y devuelve el código. */
async function invitar(s: S, admin: PersonaDePrueba, email: string, extra: Record<string, unknown> = {}) {
  const r = await s.api('POST', '/api/invitaciones', { as: admin, body: { email, rol: 'consulta', ...extra } });
  expect(r.status).toBe(201);
  return r.data.codigo;
}

const personaEn = async (s: S, admin: PersonaDePrueba | string, id: number) => {
  const r = await s.api('GET', '/api/usuarios', typeof admin === 'string' ? { cookie: admin } : { as: admin });
  expect(r.status).toBe(200);
  return r.data.find((p) => p.id === id);
};

const yo = (s: S, cookie: string) => s.api('GET', '/api/yo', { cookie });

describe('persona, relación con cada organización y cuenta', () => {
  it('una persona de Norte invitada a Sur tiene una ficha y un rol en cada una, y cambiar uno no toca el otro', async () => {
    const { s, norte, sur, adminNorte, adminSur } = await preparar();
    const ana = await s.persona({ rol: 'tecnico', organizacion_id: norte, nombre: 'Ana' });
    await s.api('PATCH', '/api/usuarios/{id}', {
      as: adminNorte,
      params: { id: ana.id },
      body: { telefono: '600 111 111', puesto: 'Técnica de turno', funciones: 'Correctivo' },
    });

    // Sur la invita como consulta; ella acepta con su contraseña de siempre.
    const codigo = await invitar(s, adminSur, ana.email);
    const consulta = await s.api('POST', '/api/invitaciones/consultar', { body: { codigo } });
    expect(consulta.data).toMatchObject({ organizacion: 'Planta Sur', tiene_cuenta: true });
    const acepta = await s.api('POST', '/api/invitaciones/aceptar', { body: { codigo, password: ana.password } });
    expect(acepta.status).toBe(200);

    // La ficha de Sur empieza vacía y se cambia sin tocar la de Norte.
    expect(await personaEn(s, adminSur, ana.id)).toMatchObject({ rol: 'consulta', telefono: '', principal: 0 });
    const cambio = await s.api('PATCH', '/api/usuarios/{id}', {
      as: adminSur,
      params: { id: ana.id },
      body: { telefono: '900 222 222', puesto: 'Auditora', notas: 'Solo lunes' },
    });
    expect(cambio.status).toBe(200);
    expect(await personaEn(s, adminNorte, ana.id)).toMatchObject({
      rol: 'tecnico',
      telefono: '600 111 111',
      puesto: 'Técnica de turno',
      funciones: 'Correctivo',
      notas: '',
      principal: 1,
    });
    expect(await personaEn(s, adminSur, ana.id)).toMatchObject({ telefono: '900 222 222', puesto: 'Auditora' });

    // Su rol es el de cada relación: técnica en Norte (ejecuta órdenes), consulta en Sur (no).
    expect((await yo(s, ana.cookie)).data).toMatchObject({ rol_aqui: 'tecnico' });
    expect((await yo(s, ana.cookie)).data.permisos).toContain('ordenes.ejecutar');
    const enSur = await entrarEn(s, ana, sur);
    expect((await yo(s, enSur)).data.rol_aqui).toBe('consulta');
    expect((await yo(s, enSur)).data.permisos).not.toContain('ordenes.ejecutar');

    // Lo de la cuenta solo se cambia desde su organización principal.
    const email = await s.api('PATCH', '/api/usuarios/{id}', {
      as: adminSur,
      params: { id: ana.id },
      body: { email: 'otra@ejemplo.org' },
    });
    expect(email.status).toBe(403);
    const contrasena = await s.api('POST', '/api/usuarios/{id}/contrasena', {
      as: adminSur,
      params: { id: ana.id },
      body: { password: GOOD_PASSWORD },
    });
    expect(contrasena.status).toBe(403);
  });

  it('terminar la relación con Sur no borra a la persona ni su relación con Norte', async () => {
    const { s, norte, sur, adminNorte, adminSur } = await preparar();
    const ana = await s.persona({ rol: 'tecnico', organizacion_id: norte, nombre: 'Ana' });
    const codigo = await invitar(s, adminSur, ana.email);
    await s.api('POST', '/api/invitaciones/aceptar', { body: { codigo, password: ana.password } });

    // La principal no se termina así.
    const principal = await s.api('POST', '/api/usuarios/{id}/relacion/baja', {
      as: adminNorte,
      params: { id: ana.id },
      body: { motivo: 'Fin' },
    });
    expect(principal.status).toBe(409);

    const baja = await s.api('POST', '/api/usuarios/{id}/relacion/baja', {
      as: adminSur,
      params: { id: ana.id },
      body: { motivo: 'Fin de la auditoría' },
    });
    expect(baja.status).toBe(200);
    expect((await personaEn(s, adminSur, ana.id))?.relacion_estado).toBe('baja');
    expect(await personaEn(s, adminNorte, ana.id)).toMatchObject({
      relacion_estado: 'activa',
      estado_cuenta: 'activa',
    });
    const orgs = (await yo(s, ana.cookie)).data.organizaciones.map((o) => o.id);
    expect(orgs).toContain(norte);
    expect(orgs).not.toContain(sur);
    const entrar = await s.request('PUT', '/api/organizacion-activa', { as: ana, body: { organizacion_id: sur } });
    expect(entrar.status).toBe(404);
  });

  it('tener acceso a Norte no da acceso a Sur, ni a sus personas ni a sus máquinas', async () => {
    const { s, norte, sur, tornoSur } = await preparar();
    const ana = await s.persona({ rol: 'administrador', organizacion_id: norte });
    expect((await yo(s, ana.cookie)).data.organizaciones.map((o) => o.id)).not.toContain(sur);
    const entrar = await s.request('PUT', '/api/organizacion-activa', { as: ana, body: { organizacion_id: sur } });
    expect(entrar.status).toBe(404);
    expect((await s.request('GET', `/api/activos/${tornoSur}`, { as: ana })).status).toBe(404);
    const jefe = await s.persona({ rol: 'responsable', organizacion_id: sur });
    expect((await s.request('PATCH', `/api/usuarios/${jefe.id}`, { as: ana, body: { puesto: 'x' } })).status).toBe(404);
  });

  it('quien administra Sur no puede «ver como» a alguien solo de Norte, ni ver Norte a través de alguien de los dos', async () => {
    const { s, norte, sur, adminSur } = await preparar();
    const soloNorte = await s.persona({ rol: 'tecnico', organizacion_id: norte });
    const fuera = await s.request('POST', '/api/ver-como', { as: adminSur, body: { usuario_id: soloNorte.id } });
    expect(fuera.status).toBe(400);
    // Ana es de Norte y también trabaja en Sur: Sur puede mirar como ella, pero solo dentro de Sur.
    const ana = await s.persona({ rol: 'tecnico', organizacion_id: norte });
    const codigo = await invitar(s, adminSur, ana.email);
    await s.api('POST', '/api/invitaciones/aceptar', { body: { codigo, password: ana.password } });
    const ver = await s.request('POST', '/api/ver-como', { as: adminSur, body: { usuario_id: ana.id } });
    expect(ver.status).toBe(200);
    const cookie = `${adminSur.cookie}; ${cookieFrom(ver, 'gmao_ver_como')}`;
    // Se mira en la organización en la que trabaja quien mira (Sur), y solo se ve Sur.
    const vista = await yo(s, cookie);
    expect(vista.status).toBe(200);
    expect(vista.data.organizacion?.id).toBe(sur);
    expect(vista.data.organizaciones.map((o) => o.id)).toEqual([sur]);
  });

  it('los permisos propios y las limitaciones por máquina puestos en Sur no cambian lo que hace en Norte', async () => {
    const { s, norte, sur, adminNorte, adminSur, tornoNorte, tornoSur } = await preparar();
    const ana = await s.persona({ rol: 'tecnico', organizacion_id: norte });
    const codigo = await invitar(s, adminSur, ana.email, { rol: 'tecnico' });
    await s.api('POST', '/api/invitaciones/aceptar', { body: { codigo, password: ana.password } });
    // En Sur: prohibido ejecutar y limitada a su torno.
    await s.api('PUT', '/api/usuarios/{id}/permisos', {
      as: adminSur,
      params: { id: ana.id },
      body: { permisos: [{ permiso: 'ordenes.ejecutar', concedido: false }] },
    });
    await s.api('PUT', '/api/usuarios/{id}/activos', {
      as: adminSur,
      params: { id: ana.id },
      body: { activos: [tornoSur] },
    });
    const enSur = await entrarEn(s, ana, sur);
    expect((await yo(s, enSur)).data).toMatchObject({ activos_limitados: true });
    expect((await yo(s, enSur)).data.permisos).not.toContain('ordenes.ejecutar');
    // En Norte, todo como estaba.
    expect((await yo(s, ana.cookie)).data).toMatchObject({ activos_limitados: false });
    expect((await yo(s, ana.cookie)).data.permisos).toContain('ordenes.ejecutar');
    expect((await s.request('GET', `/api/activos/${tornoNorte}`, { as: ana })).status).toBe(200);
    // Quien administra Norte no ve lo puesto en Sur.
    const accesos = await s.api('GET', '/api/usuarios/{id}/accesos', { as: adminNorte, params: { id: ana.id } });
    expect(accesos.data).toMatchObject({ permisos: [], activos: [] });
  });

  it('cambiar el email no rompe nada: el id sigue siendo el mismo y el historial la sigue nombrando', async () => {
    const { s, norte, adminNorte, tornoNorte } = await preparar();
    const ana = await s.persona({ rol: 'responsable', organizacion_id: norte, nombre: 'Ana' });
    const orden = await s.api('POST', '/api/ordenes', {
      as: ana,
      body: { activo_id: tornoNorte, titulo: 'Ruido', tipo: 'correctiva', prioridad: 2 },
    });
    await s.api('PATCH', '/api/usuarios/{id}', {
      as: adminNorte,
      params: { id: ana.id },
      body: { email: 'ana@nuevo.org' },
    });
    const entrar = await s.api('POST', '/api/entrar', { body: { email: 'ana@nuevo.org', password: ana.password } });
    expect(entrar.status).toBe(200);
    const o = await s.api('GET', '/api/ordenes/{id}', { as: adminNorte, params: { id: orden.data.id } });
    expect(o.data).toMatchObject({ solicitante_id: ana.id, solicitante: 'Ana' });
  });
});

describe('tipologías', () => {
  it('crear una tipología y ponérsela a alguien no le da ningún permiso', async () => {
    const { s, norte, adminNorte } = await preparar();
    const central = await s.persona({ rol: 'plataforma' });
    const nueva = await s.api('POST', '/api/maestros/{lista}', {
      as: central,
      params: { lista: 'tipologias' },
      body: { codigo: 'BECARIO', nombre: 'Personal en prácticas' },
    });
    expect(nueva.status).toBe(201);
    const ana = await s.persona({ rol: 'operador', organizacion_id: norte });
    const antes = (await yo(s, ana.cookie)).data.permisos;
    const cambio = await s.api('PATCH', '/api/usuarios/{id}', {
      as: adminNorte,
      params: { id: ana.id },
      body: { tipologia: 'becario' },
    });
    expect(cambio.status).toBe(200);
    expect((await yo(s, ana.cookie)).data.permisos).toEqual(antes);
    expect((await personaEn(s, adminNorte, ana.id))?.tipologia).toBe('becario');
    const noExiste = await s.api('PATCH', '/api/usuarios/{id}', {
      as: adminNorte,
      params: { id: ana.id },
      body: { tipologia: 'inventada' },
    });
    expect(noExiste.status).toBe(400);
  });
});

describe('invitaciones', () => {
  it('una invitación caducada, anulada o ya usada no activa ninguna cuenta', async () => {
    const { s, adminNorte } = await preparar();
    const caducada = await invitar(s, adminNorte, 'caducada@ejemplo.org');
    await s.db
      .prepare("UPDATE invitaciones SET caduca = datetime('now', '-1 minute') WHERE lower(email) = ?")
      .bind('caducada@ejemplo.org')
      .run();
    const r1 = await s.api('POST', '/api/invitaciones/aceptar', {
      body: { codigo: caducada, nombre: 'Caducada', password: GOOD_PASSWORD },
    });
    expect(r1.status).toBe(400);

    const anulada = await s.api('POST', '/api/invitaciones', {
      as: adminNorte,
      body: { email: 'anulada@ejemplo.org', rol: 'operador' },
    });
    await s.api('POST', '/api/invitaciones/{id}/revocar', { as: adminNorte, params: { id: anulada.data.id } });
    const r2 = await s.api('POST', '/api/invitaciones/aceptar', {
      body: { codigo: anulada.data.codigo, nombre: 'Anulada', password: GOOD_PASSWORD },
    });
    expect(r2.status).toBe(400);

    const buena = await invitar(s, adminNorte, 'nueva@ejemplo.org');
    const r3 = await s.api('POST', '/api/invitaciones/aceptar', {
      body: { codigo: buena, nombre: 'Nueva', password: GOOD_PASSWORD },
    });
    expect(r3.status).toBe(200);
    const r4 = await s.api('POST', '/api/invitaciones/aceptar', {
      body: { codigo: buena, nombre: 'Otra vez', password: GOOD_PASSWORD },
    });
    expect(r4.status).toBe(400);
    const r5 = await s.api('POST', '/api/invitaciones/aceptar', {
      body: { codigo: 'f'.repeat(64), nombre: 'Inventada', password: GOOD_PASSWORD },
    });
    expect(r5.status).toBe(400);

    const cuentas = await s.db
      .prepare("SELECT email FROM usuarios WHERE email LIKE '%@ejemplo.org' AND email IN (?, ?, ?)")
      .bind('caducada@ejemplo.org', 'anulada@ejemplo.org', 'nueva@ejemplo.org')
      .all<{ email: string }>();
    expect(cuentas.results.map((c) => c.email)).toEqual(['nueva@ejemplo.org']);
    // En la base solo está el resumen del código, nunca el código.
    const guardado = await s.db
      .prepare('SELECT codigo_hash FROM invitaciones WHERE lower(email) = ?')
      .bind('nueva@ejemplo.org')
      .first<{ codigo_hash: string }>();
    expect(guardado?.codigo_hash).not.toBe(buena);
  });

  it('sin permiso no se invita, ni se da un rol con permisos que no se tienen', async () => {
    const { s, norte, adminNorte } = await preparar();
    const jefa = await s.persona({ rol: 'responsable', organizacion_id: norte });
    await s.conSegundoFactor(jefa.id);
    const sinPermiso = await s.api('POST', '/api/invitaciones', {
      as: jefa,
      body: { email: 'x@ejemplo.org', rol: 'operador' },
    });
    expect(sinPermiso.status).toBe(403);
    // Con `usuarios.gestionar` como permiso propio, sigue sin poder invitar a un administrador.
    await s.api('PUT', '/api/usuarios/{id}/permisos', {
      as: adminNorte,
      params: { id: jefa.id },
      body: { permisos: [{ permiso: 'usuarios.gestionar', concedido: true }] },
    });
    const admin = await s.api('POST', '/api/invitaciones', {
      as: jefa,
      body: { email: 'y@ejemplo.org', rol: 'administrador' },
    });
    expect(admin.status).toBe(403);
    const ok = await s.api('POST', '/api/invitaciones', { as: jefa, body: { email: 'y@ejemplo.org', rol: 'tecnico' } });
    expect(ok.status).toBe(201);
  });

  it('con una cuenta que ya existe, hace falta su contraseña', async () => {
    const { s, norte, adminSur } = await preparar();
    const ana = await s.persona({ rol: 'tecnico', organizacion_id: norte });
    const codigo = await invitar(s, adminSur, ana.email);
    const mal = await s.api('POST', '/api/invitaciones/aceptar', { body: { codigo, password: 'No-es-la-suya-123' } });
    expect(mal.status).toBe(401);
    const bien = await s.api('POST', '/api/invitaciones/aceptar', { body: { codigo, password: ana.password } });
    expect(bien.status).toBe(200);
  });
});

describe('estado de la cuenta', () => {
  it('una cuenta suspendida o bloqueada no entra ni conserva sus sesiones; reactivada, vuelve a entrar', async () => {
    const { s, norte, adminNorte, adminSur } = await preparar();
    const ana = await s.persona({ rol: 'tecnico', organizacion_id: norte });
    const sinMotivo = await s.api('POST', '/api/usuarios/{id}/estado', {
      as: adminNorte,
      params: { id: ana.id },
      body: { estado: 'suspendida' },
    });
    expect(sinMotivo.status).toBe(400);
    for (const estado of ['suspendida', 'bloqueada'] as const) {
      const r = await s.api('POST', '/api/usuarios/{id}/estado', {
        as: adminNorte,
        params: { id: ana.id },
        body: { estado, motivo: 'Revisión de seguridad' },
      });
      expect(r.status).toBe(200);
      expect((await yo(s, ana.cookie)).status).toBe(401);
      const entrar = await s.api('POST', '/api/entrar', { body: { email: ana.email, password: ana.password } });
      expect(entrar.status).toBe(401);
    }
    // Desde otra organización no se toca su cuenta.
    const fuera = await s.api('POST', '/api/usuarios/{id}/estado', {
      as: adminSur,
      params: { id: ana.id },
      body: { estado: 'activa' },
    });
    expect(fuera.status).toBe(404);
    await s.api('POST', '/api/usuarios/{id}/estado', {
      as: adminNorte,
      params: { id: ana.id },
      body: { estado: 'activa' },
    });
    const entrar = await s.api('POST', '/api/entrar', { body: { email: ana.email, password: ana.password } });
    expect(entrar.status).toBe(200);
  });
});

describe('personal externo temporal', () => {
  it('necesita fecha de fin y responsable, y al llegar la fecha deja de entrar solo', async () => {
    const { s, norte, adminNorte } = await preparar();
    const jefa = await s.persona({ rol: 'responsable', organizacion_id: norte });
    const sinFecha = await s.api('POST', '/api/usuarios', {
      as: adminNorte,
      body: {
        nombre: 'Contrata',
        email: 'contrata@ejemplo.org',
        password: GOOD_PASSWORD,
        rol: 'tecnico',
        tipologia: 'externo',
      },
    });
    expect(sinFecha.status).toBe(400);
    const sinResponsable = await s.api('POST', '/api/usuarios', {
      as: adminNorte,
      body: {
        nombre: 'Contrata',
        email: 'contrata@ejemplo.org',
        password: GOOD_PASSWORD,
        rol: 'tecnico',
        tipologia: 'externo',
        vigente_hasta: '2099-01-31',
      },
    });
    expect(sinResponsable.status).toBe(400);
    const alta = await s.api('POST', '/api/usuarios', {
      as: adminNorte,
      body: {
        nombre: 'Contrata',
        email: 'contrata@ejemplo.org',
        password: GOOD_PASSWORD,
        rol: 'tecnico',
        tipologia: 'externo',
        vigente_hasta: '2099-01-31',
        responsable_id: jefa.id,
      },
    });
    expect(alta.status).toBe(201);
    const cookie = await s.sesionPara(alta.data.id);
    await s.db.prepare('UPDATE usuarios SET debe_cambiar_contrasena = 0 WHERE id = ?').bind(alta.data.id).run();
    expect((await yo(s, cookie)).status).toBe(200);
    // Llega la fecha: sin que nadie haga nada, la sesión abierta deja de valer y no puede volver a entrar.
    await s.db
      .prepare("UPDATE usuarios SET vigente_hasta = datetime('now', '-1 second') WHERE id = ?")
      .bind(alta.data.id)
      .run();
    expect((await yo(s, cookie)).status).toBe(401);
    const entrar = await s.api('POST', '/api/entrar', {
      body: { email: 'contrata@ejemplo.org', password: GOOD_PASSWORD },
    });
    expect(entrar.status).toBe(401);
  });

  it('una relación con fecha de fin deja de dar acceso a esa organización cuando llega', async () => {
    const { s, norte, sur, adminSur } = await preparar();
    const ana = await s.persona({ rol: 'tecnico', organizacion_id: norte });
    const codigo = await invitar(s, adminSur, ana.email, { hasta: '2099-12-31' });
    await s.api('POST', '/api/invitaciones/aceptar', { body: { codigo, password: ana.password } });
    expect((await yo(s, ana.cookie)).data.organizaciones.map((o) => o.id)).toContain(sur);
    await s.db
      .prepare(
        "UPDATE relaciones SET hasta = datetime('now', '-1 second') WHERE usuario_id = ? AND organizacion_id = ?",
      )
      .bind(ana.id, sur)
      .run();
    const orgs = (await yo(s, ana.cookie)).data.organizaciones.map((o) => o.id);
    expect(orgs).not.toContain(sur);
    expect(orgs).toContain(norte);
  });
});

describe('cuentas técnicas', () => {
  it('entran solo con su credencial; rotarla anula la anterior y no toca ninguna cuenta personal', async () => {
    const { s, norte, adminNorte } = await preparar();
    const jefa = await s.persona({ rol: 'responsable', organizacion_id: norte });
    const alta = await s.api('POST', '/api/cuentas-tecnicas', {
      as: adminNorte,
      body: {
        nombre: 'Lector de contadores',
        finalidad: 'Subir lecturas de horas',
        rol: 'operador',
        responsable_id: jefa.id,
      },
    });
    expect(alta.status).toBe(201);
    const conCredencial = (k: string) => ({ headers: { authorization: `Bearer ${k}` } });
    const r = await s.api('GET', '/api/yo', conCredencial(alta.data.credencial));
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ nombre: 'Lector de contadores', rol_aqui: 'operador' });

    // No hay contraseña con la que entrar.
    const email = (await s.db
      .prepare('SELECT email FROM usuarios WHERE id = ?')
      .bind(alta.data.id)
      .first<{ email: string }>())!.email;
    const entrar = await s.api('POST', '/api/entrar', { body: { email, password: GOOD_PASSWORD } });
    expect(entrar.status).toBe(401);

    const rotada = await s.api('POST', '/api/cuentas-tecnicas/{id}/rotar', {
      as: adminNorte,
      params: { id: alta.data.id },
    });
    expect(rotada.status).toBe(200);
    expect((await s.api('GET', '/api/yo', conCredencial(alta.data.credencial))).status).toBe(401);
    expect((await s.api('GET', '/api/yo', conCredencial(rotada.data.credencial))).status).toBe(200);
    expect((await yo(s, jefa.cookie)).status).toBe(200);
    expect((await yo(s, adminNorte.cookie)).status).toBe(200);

    // Lo que hace queda en la auditoría como hecho por una cuenta técnica (aquí, un intento denegado).
    const denegado = await s.request('GET', '/api/usuarios', conCredencial(rotada.data.credencial));
    expect(denegado.status).toBe(403);
    await s.settle();
    const apunte = await s.db
      .prepare("SELECT iniciador FROM auditoria WHERE usuario_id = ? AND accion = 'acceso.denegado'")
      .bind(alta.data.id)
      .first<{ iniciador: string }>();
    expect(apunte?.iniciador).toBe('tecnica');
    const lista = await s.api('GET', '/api/cuentas-tecnicas', { as: adminNorte });
    expect(lista.data).toEqual([expect.objectContaining({ id: alta.data.id, responsable: jefa.nombre })]);
  });

  it('no se crea una cuenta técnica con un rol que da más de lo que tiene quien la crea, ni sin responsable', async () => {
    const { s, norte, adminNorte } = await preparar();
    const jefa = await s.persona({ rol: 'responsable', organizacion_id: norte });
    await s.conSegundoFactor(jefa.id);
    await s.api('PUT', '/api/usuarios/{id}/permisos', {
      as: adminNorte,
      params: { id: jefa.id },
      body: { permisos: [{ permiso: 'usuarios.gestionar', concedido: true }] },
    });
    const admin = await s.api('POST', '/api/cuentas-tecnicas', {
      as: jefa,
      body: { nombre: 'Integración', finalidad: 'ERP', rol: 'administrador', responsable_id: jefa.id },
    });
    expect(admin.status).toBe(403);
    const sinResponsable = await s.request('POST', '/api/cuentas-tecnicas', {
      as: jefa,
      body: { nombre: 'Integración', finalidad: 'ERP', rol: 'operador' },
    });
    expect(sinResponsable.status).toBe(400);
  });
});

describe('preferencias personales', () => {
  it('se guardan las de presentación y nada más: no tocan la seguridad', async () => {
    const { s, norte } = await preparar();
    const ana = await s.persona({ rol: 'operador', organizacion_id: norte });
    const antes = (await yo(s, ana.cookie)).data;
    const r = await s.api('PUT', '/api/yo/preferencias', { as: ana, body: { tema: 'oscuro', densidad: 'compacta' } });
    expect(r.status).toBe(200);
    expect(r.data).toEqual({ tema: 'oscuro', densidad: 'compacta' });
    const colada = await s.request('PUT', '/api/yo/preferencias', {
      as: ana,
      body: { debe_cambiar_contrasena: 0, rol: 'administrador' },
    });
    expect(colada.status).toBe(400);
    const despues = (await yo(s, ana.cookie)).data;
    expect(despues.preferencias).toEqual({ tema: 'oscuro', densidad: 'compacta' });
    expect(despues.permisos).toEqual(antes.permisos);
    expect(despues.rol).toBe('operador');
  });
});

describe('delegaciones temporales', () => {
  async function conDelegacion() {
    const base = await preparar();
    const { s, norte } = base;
    const jefa = await s.persona({ rol: 'responsable', organizacion_id: norte, nombre: 'Jefa' });
    const tecnico = await s.persona({ rol: 'tecnico', organizacion_id: norte, nombre: 'Técnico' });
    return { ...base, jefa, tecnico };
  }

  it('se delega lo que se tiene por el rol, por un tiempo, y deja de valer al caducar', async () => {
    const { s, jefa, tecnico } = await conDelegacion();
    expect((await yo(s, tecnico.cookie)).data.permisos).not.toContain('ordenes.planificar');
    const puede = await s.api('GET', '/api/delegaciones/delegables', { as: jefa });
    expect(puede.data).toContain('ordenes.planificar');
    expect(puede.data).not.toContain('usuarios.gestionar');
    const d = await s.api('POST', '/api/delegaciones', {
      as: jefa,
      body: {
        beneficiario_id: tecnico.id,
        permisos: ['ordenes.planificar'],
        motivo: 'Vacaciones',
        hasta: '2099-01-01',
      },
    });
    expect(d.status).toBe(400); // más de 90 días
    const hasta = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
    const ok = await s.api('POST', '/api/delegaciones', {
      as: jefa,
      body: { beneficiario_id: tecnico.id, permisos: ['ordenes.planificar'], motivo: 'Vacaciones', hasta },
    });
    expect(ok.status).toBe(201);
    expect((await yo(s, tecnico.cookie)).data.permisos).toContain('ordenes.planificar');

    // Caduca mientras trabaja: en la siguiente petición ya no lo tiene.
    await s.db
      .prepare("UPDATE delegaciones SET hasta = datetime('now', '-1 second') WHERE id = ?")
      .bind(ok.data.id)
      .run();
    expect((await yo(s, tecnico.cookie)).data.permisos).not.toContain('ordenes.planificar');
    const planificar = await s.request('GET', '/api/plan?desde=2026-01-05&hasta=2026-01-11', { as: tecnico });
    expect(planificar.status).toBe(403);
  });

  it('no se delega lo que no se puede delegar: la administración, lo que no se tiene ni lo delegado', async () => {
    const { s, norte, adminNorte, jefa, tecnico } = await conDelegacion();
    const hasta = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
    const pedir = (as: PersonaDePrueba, beneficiario_id: number, permisos: string[]) =>
      s.request('POST', '/api/delegaciones', { as, body: { beneficiario_id, permisos, motivo: 'Prueba', hasta } });
    expect((await pedir(adminNorte, jefa.id, ['usuarios.gestionar'])).status).toBe(403);
    expect((await pedir(adminNorte, jefa.id, ['organizaciones.gestionar'])).status).toBe(403);
    expect((await pedir(tecnico, jefa.id, ['costes.gestionar'])).status).toBe(403);
    expect((await pedir(jefa, jefa.id, ['ordenes.planificar'])).status).toBe(400);
    // El técnico recibe «planificar» y no puede pasárselo a otro.
    expect((await pedir(jefa, tecnico.id, ['ordenes.planificar'])).status).toBe(201);
    const otro = await s.persona({ rol: 'operador', organizacion_id: norte });
    expect((await pedir(tecnico, otro.id, ['ordenes.planificar'])).status).toBe(403);
    // A alguien de otra organización, tampoco.
    const deSur = await s.persona({ rol: 'operador', organizacion_id: await s.organizacion() });
    expect((await pedir(jefa, deSur.id, ['ordenes.planificar'])).status).toBe(400);
  });

  it('si quien delegó pierde el permiso, o revoca, la delegación deja de dar nada', async () => {
    const { s, adminNorte, jefa, tecnico } = await conDelegacion();
    const hasta = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
    const d = await s.api('POST', '/api/delegaciones', {
      as: jefa,
      body: {
        beneficiario_id: tecnico.id,
        permisos: ['ordenes.planificar', 'costes.gestionar'],
        motivo: 'Baja',
        hasta,
      },
    });
    expect(d.status).toBe(201);
    // A la jefa le prohíben «costes.gestionar»: el técnico conserva solo «planificar».
    await s.api('PUT', '/api/usuarios/{id}/permisos', {
      as: adminNorte,
      params: { id: jefa.id },
      body: { permisos: [{ permiso: 'costes.gestionar', concedido: false }] },
    });
    const permisos = (await yo(s, tecnico.cookie)).data.permisos;
    expect(permisos).toContain('ordenes.planificar');
    expect(permisos).not.toContain('costes.gestionar');
    // La jefa pasa a operadora: ya no tiene «planificar» y el técnico tampoco.
    await s.api('PATCH', '/api/usuarios/{id}', { as: adminNorte, params: { id: jefa.id }, body: { rol: 'operador' } });
    expect((await yo(s, tecnico.cookie)).data.permisos).not.toContain('ordenes.planificar');
    await s.api('PATCH', '/api/usuarios/{id}', {
      as: adminNorte,
      params: { id: jefa.id },
      body: { rol: 'responsable' },
    });
    expect((await yo(s, tecnico.cookie)).data.permisos).toContain('ordenes.planificar');
    // Revocada, se acabó.
    const r = await s.api('POST', '/api/delegaciones/{id}/revocar', { as: jefa, params: { id: d.data.id } });
    expect(r.status).toBe(200);
    expect((await yo(s, tecnico.cookie)).data.permisos).not.toContain('ordenes.planificar');
    const otraVez = await s.api('POST', '/api/delegaciones/{id}/revocar', { as: jefa, params: { id: d.data.id } });
    expect(otraVez.status).toBe(409);
    // La simulación explica de dónde le venía.
    const lista = await s.api('GET', '/api/delegaciones', { as: tecnico });
    expect(lista.data[0]).toMatchObject({ otorgante: 'Jefa', vigente: false });
  });
});

describe('baja controlada', () => {
  it('revoca todo, pasa lo suyo a otra persona y el historial la sigue nombrando', async () => {
    const { s, norte, adminNorte, tornoNorte } = await preparar();
    const ana = await s.persona({ rol: 'tecnico', organizacion_id: norte, nombre: 'Ana' });
    const luis = await s.persona({ rol: 'tecnico', organizacion_id: norte, nombre: 'Luis' });
    const orden = await s.api('POST', '/api/ordenes', {
      as: ana,
      body: { activo_id: tornoNorte, titulo: 'Fuga', tipo: 'correctiva', prioridad: 2 },
    });
    await s.db
      .prepare("UPDATE ordenes SET asignado_id = ?, estado = 'asignada' WHERE id = ?")
      .bind(ana.id, orden.data.id)
      .run();

    const sinReasignar = await s.api('POST', '/api/usuarios/{id}/baja', {
      as: adminNorte,
      params: { id: ana.id },
      body: { motivo: 'Fin de contrato' },
    });
    expect(sinReasignar.status).toBe(409);
    const sinMotivo = await s.request('POST', `/api/usuarios/${ana.id}/baja`, {
      as: adminNorte,
      body: { reasignar_a: luis.id },
    });
    expect(sinMotivo.status).toBe(400);
    const baja = await s.api('POST', '/api/usuarios/{id}/baja', {
      as: adminNorte,
      params: { id: ana.id },
      body: { motivo: 'Fin de contrato', reasignar_a: luis.id },
    });
    expect(baja.status).toBe(200);

    expect((await yo(s, ana.cookie)).status).toBe(401);
    expect((await s.api('POST', '/api/entrar', { body: { email: ana.email, password: ana.password } })).status).toBe(
      401,
    );
    const o = await s.api('GET', '/api/ordenes/{id}', { as: adminNorte, params: { id: orden.data.id } });
    expect(o.data).toMatchObject({ asignado_id: luis.id, solicitante_id: ana.id, solicitante: 'Ana' });
    expect(await personaEn(s, adminNorte, ana.id)).toMatchObject({ estado_cuenta: 'baja', relacion_estado: 'baja' });
    const apunte = await s.db
      .prepare("SELECT motivo FROM auditoria WHERE accion = 'usuario.baja' AND objeto = ?")
      .bind(`usuario:${ana.id}`)
      .first<{ motivo: string }>();
    expect(apunte?.motivo).toBe('Fin de contrato');
    // Una baja es definitiva.
    const reactivar = await s.api('POST', '/api/usuarios/{id}/estado', {
      as: adminNorte,
      params: { id: ana.id },
      body: { estado: 'activa' },
    });
    expect(reactivar.status).toBe(404);
  });

  it('nadie se da de baja a sí mismo, y desde otra organización no se da de baja a nadie', async () => {
    const { s, norte, adminNorte, adminSur } = await preparar();
    const ana = await s.persona({ rol: 'tecnico', organizacion_id: norte });
    const codigo = await invitar(s, adminSur, ana.email);
    await s.api('POST', '/api/invitaciones/aceptar', { body: { codigo, password: ana.password } });
    const propia = await s.api('POST', '/api/usuarios/{id}/baja', {
      as: adminNorte,
      params: { id: adminNorte.id },
      body: { motivo: 'x' },
    });
    expect(propia.status).toBe(400);
    const fuera = await s.api('POST', '/api/usuarios/{id}/baja', {
      as: adminSur,
      params: { id: ana.id },
      body: { motivo: 'x' },
    });
    expect(fuera.status).toBe(403);
  });
});
