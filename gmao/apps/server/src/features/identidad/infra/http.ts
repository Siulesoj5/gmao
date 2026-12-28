import { Hono } from 'hono';
import { comprobarCuotaAlta } from '../../derechos/infra/repo.ts';
import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar, sentenciaAuditoria } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { hashPassword, randomHex, sha256, verifyPassword } from '../../../shared/crypto.ts';
import { fail } from '../../../shared/errors.ts';
import { caducidad, nowStamp, oneOf, optionalId, param, text, nombrePersona } from '../../../shared/http.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { simularPermisos } from '../../organizaciones/infra/contexto.ts';
import { demasiadosFallos } from '../../sesion/domain/limites.ts';
import { apuntarFallo, contarFallos } from '../../sesion/infra/d1-repo.ts';
import { abrirSesion, ponerCookieOrganizacion } from '../../sesion/infra/sesion.ts';
import { checkEmail, checkPassword } from '../../usuarios/domain/credenciales.ts';
import {
  esPermiso,
  PERMISOS_CENTRALES,
  permisosDe,
  ROLES,
  type Permiso,
  type Rol,
} from '../../usuarios/domain/roles.ts';
import { buscarPersona, crearPersona } from '../../usuarios/infra/d1-repo.ts';
import {
  comprobarDelegacion,
  comprobarExterno,
  DIAS_INVITACION,
  DIAS_MAXIMOS_DELEGACION,
  DIAS_MAXIMOS_INVITACION,
  delegables,
  motivoInvitacionNoValida,
  TIPOLOGIA_TECNICA,
} from '../domain/reglas.ts';

/**
 * Identidad: invitaciones, cuentas técnicas y delegaciones temporales. Se monta en /api. Las personas y sus
 * relaciones con las organizaciones están en features/usuarios. Ver docs/ingenieria/adr/0014-identidad-relaciones-y-cuentas.md.
 */
export const identidad = new Hono<AppEnv>();

type C = Context<AppEnv>;

const enDias = (dias: number, desde = new Date()) => nowStamp(new Date(desde.getTime() + dias * 86_400_000));

/**
 * Nadie da a otro (por invitación o en una cuenta técnica) un rol con permisos que él no tiene aquí. Los de ámbito
 * central no cuentan: solo valen desde la organización central, se tengan o no.
 */
function comprobarRolQueSeDa(u: SessionUser, rol: Rol): void {
  const falta = permisosDe(rol).find((p) => !PERMISOS_CENTRALES.includes(p) && !tiene(u, p));
  if (falta) fail(403, `No puedes dar ese rol: incluye «${falta}» y tú no lo tienes aquí`);
}

async function comprobarTipologia(db: D1Database, v: unknown): Promise<string> {
  const codigo = text(v, 'la tipología', 20);
  if (codigo === TIPOLOGIA_TECNICA) fail(400, 'Las cuentas técnicas se crean desde «Cuentas técnicas»');
  if (!(await db.prepare('SELECT 1 FROM tipologias_usuario WHERE codigo = ? AND activo = 1').bind(codigo).first()))
    fail(400, 'Esa tipología no existe');
  return codigo;
}

async function comprobarResponsable(db: D1Database, org: number, id: number | null): Promise<void> {
  if (id === null) return;
  const p = await buscarPersona(db, id, org);
  if (!p || p.tecnica || p.estado_cuenta !== 'activa')
    fail(400, 'El responsable tiene que ser una persona activa de esta organización');
}

// ── Invitaciones ──────────────────────────────────────────────────────────────────────────────────────────────

interface FilaInvitacion {
  id: number;
  organizacion_id: number;
  email: string;
  rol: Rol;
  tipologia: string;
  hasta: string | null;
  responsable_id: number | null;
  caduca: string;
  estado: 'pendiente' | 'aceptada' | 'revocada';
}

identidad.get('/invitaciones', async (c) => {
  requirePermiso(c, 'usuarios.gestionar');
  const ahora = nowStamp();
  const { results } = await c.env.DB.prepare(
    `SELECT i.id, i.email, i.rol, i.tipologia, i.hasta, i.caduca, i.estado, u.nombre AS creada_por, i.creada_por AS creada_por_id, i.creado, i.usada
     FROM invitaciones i JOIN usuarios u ON u.id = i.creada_por WHERE i.organizacion_id = ? ORDER BY i.creado DESC`,
  )
    .bind(orgDe(c.get('user')))
    .all<OpResponse<'getInvitaciones'>[number]>();
  return reply<'getInvitaciones'>(
    c,
    results.map((i) => ({ ...i, estado: i.estado === 'pendiente' && i.caduca <= ahora ? 'caducada' : i.estado })),
  );
});

/**
 * Invitar a alguien a la organización. Solo se guarda el resumen del código: se enseña una vez, para mandarlo a la
 * persona. Una invitación caduca (7 días por defecto, como mucho 30) y se puede anular.
 */
identidad.post('/invitaciones', async (c) => {
  requirePermiso(c, 'usuarios.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postInvitaciones'>(c);
  const email = checkEmail(b.email);
  const rol = oneOf(b.rol, ROLES, 'Rol');
  comprobarRolQueSeDa(u, rol);
  const tipologia = b.tipologia === undefined ? 'interno' : await comprobarTipologia(db, b.tipologia);
  const hasta = caducidad(b.hasta, 'Fin de acceso');
  const responsable_id = optionalId(b.responsable_id, 'Responsable');
  const ahora = nowStamp();
  comprobarExterno({ tipologia, vigente_hasta: hasta, responsable_id }, ahora);
  if (hasta !== null && hasta <= ahora) fail(400, 'La fecha de fin de acceso tiene que ser futura');
  await comprobarResponsable(db, org, responsable_id);
  const dias = b.dias === undefined ? DIAS_INVITACION : Number(b.dias);
  if (!Number.isInteger(dias) || dias < 1 || dias > DIAS_MAXIMOS_INVITACION)
    fail(400, `Una invitación vale entre 1 y ${DIAS_MAXIMOS_INVITACION} días`);
  await comprobarCuotaAlta(db, org, 'personas', ahora.slice(0, 10));
  const ya = await db
    .prepare(
      `SELECT 1 FROM relaciones r JOIN usuarios x ON x.id = r.usuario_id
       WHERE lower(x.email) = ? AND r.organizacion_id = ? AND r.estado = 'activa'`,
    )
    .bind(email, org)
    .first();
  if (ya) fail(409, 'Esa persona ya trabaja en esta organización');
  if (
    await db
      .prepare(
        "SELECT 1 FROM invitaciones WHERE lower(email) = ? AND organizacion_id = ? AND estado = 'pendiente' AND caduca > ?",
      )
      .bind(email, org, ahora)
      .first()
  )
    fail(409, 'Ya hay una invitación pendiente para ese email: anúlala antes de mandar otra');
  const codigo = randomHex(32);
  const caduca = enDias(dias);
  const fila = await db
    .prepare(
      `INSERT INTO invitaciones (organizacion_id, email, rol, tipologia, hasta, responsable_id, codigo_hash, caduca,
         creada_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(org, email, rol, tipologia, hasta, responsable_id, await sha256(codigo), caduca, u.id)
    .first<{ id: number }>();
  // El apunte no lleva el email: basta con la invitación.
  await auditar(c, {
    accion: 'invitacion.alta',
    modulo: 'usuarios',
    objeto: `invitacion:${fila!.id}`,
    detalle: `Rol ${rol}, tipología ${tipologia}, caduca ${caduca}`,
  }).run();
  return reply<'postInvitaciones'>(c, { id: fila!.id, codigo, caduca }, 201);
});

identidad.post('/invitaciones/:id/revocar', async (c) => {
  requirePermiso(c, 'usuarios.gestionar');
  const db = c.env.DB;
  const id = param(c);
  const r = await db
    .prepare(
      "UPDATE invitaciones SET estado = 'revocada' WHERE id = ? AND organizacion_id = ? AND estado = 'pendiente'",
    )
    .bind(id, orgDe(c.get('user')))
    .run();
  if (!r.meta.changes) fail(404, 'No hay ninguna invitación pendiente con ese número');
  await auditar(c, { accion: 'invitacion.revocada', modulo: 'usuarios', objeto: `invitacion:${id}` }).run();
  return reply<'postInvitacionesByIdRevocar'>(c, { ok: true });
});

/** La invitación de un código, si se puede usar todavía. Si no, 400 con el motivo. */
async function invitacionValida(db: D1Database, codigo: unknown): Promise<FilaInvitacion & { codigo_hash: string }> {
  const limpio = typeof codigo === 'string' && /^[0-9a-f]{64}$/.test(codigo) ? codigo : '';
  const hash = await sha256(limpio || 'no-vale');
  const i = limpio
    ? await db
        .prepare(
          `SELECT id, organizacion_id, email, rol, tipologia, hasta, responsable_id, caduca, estado, codigo_hash
           FROM invitaciones WHERE codigo_hash = ?`,
        )
        .bind(hash)
        .first<FilaInvitacion & { codigo_hash: string }>()
    : null;
  const motivo = motivoInvitacionNoValida(i, nowStamp());
  if (motivo) fail(400, motivo);
  return i!;
}

/** Los intentos con códigos o contraseñas que no valen se cuentan igual que al entrar. */
async function claves(c: C, codigo: unknown) {
  return {
    conexion: await sha256(`ip:${c.req.header('cf-connecting-ip') ?? ''}`),
    codigo: await sha256(`invitacion:${String(codigo ?? '').slice(0, 100)}`),
  };
}

identidad.post('/invitaciones/consultar', async (c) => {
  const db = c.env.DB;
  const b = await readOpBody<'postInvitacionesConsultar'>(c);
  const k = await claves(c, b.codigo);
  if (demasiadosFallos(...(await contarFallos(db, k.codigo, k.conexion))))
    fail(429, 'Demasiados intentos fallidos. Espera 15 minutos y vuelve a probar.');
  let i: FilaInvitacion;
  try {
    i = await invitacionValida(db, b.codigo);
  } catch (err) {
    await apuntarFallo(db, k.codigo, k.conexion);
    throw err;
  }
  const [org, cuenta] = await db.batch([
    db.prepare('SELECT nombre FROM organizaciones WHERE id = ?').bind(i.organizacion_id),
    db.prepare('SELECT 1 FROM usuarios WHERE lower(email) = ?').bind(i.email.toLowerCase()),
  ]);
  return reply<'postInvitacionesConsultar'>(c, {
    organizacion: String((org?.results[0] as { nombre?: string } | undefined)?.nombre ?? ''),
    email: i.email,
    tiene_cuenta: (cuenta?.results.length ?? 0) > 0,
    caduca: i.caduca,
  });
});

/**
 * Aceptar una invitación. Sin cuenta, se crea (con la tipología, la vigencia y el responsable de la invitación). Con
 * cuenta, la persona demuestra que es ella con su contraseña y se añade la relación con la organización (o se
 * reabre, si la tuvo). La invitación solo vale una vez: si dos la usan a la vez, solo una lo consigue.
 */
identidad.post('/invitaciones/aceptar', async (c) => {
  const db = c.env.DB;
  const b = await readOpBody<'postInvitacionesAceptar'>(c);
  const k = await claves(c, b.codigo);
  if (demasiadosFallos(...(await contarFallos(db, k.codigo, k.conexion))))
    fail(429, 'Demasiados intentos fallidos. Espera 15 minutos y vuelve a probar.');
  const fallo = async (status: 400 | 401 | 409, msg: string): Promise<never> => {
    await apuntarFallo(db, k.codigo, k.conexion);
    return fail(status, msg);
  };
  let i: FilaInvitacion & { codigo_hash: string };
  try {
    i = await invitacionValida(db, b.codigo);
  } catch (err) {
    await apuntarFallo(db, k.codigo, k.conexion);
    throw err;
  }
  const ahora = nowStamp();
  // Al aceptar se vuelve a mirar la cuota: entre la invitación y hoy se han podido dar de alta otras personas.
  await comprobarCuotaAlta(db, i.organizacion_id, 'personas', ahora.slice(0, 10));
  const existente = await db
    .prepare(
      `SELECT id, password_hash, password_salt, tecnica, estado_cuenta, vigente_hasta FROM usuarios
       WHERE lower(email) = ?`,
    )
    .bind(i.email.toLowerCase())
    .first<{
      id: number;
      password_hash: string;
      password_salt: string;
      tecnica: number;
      estado_cuenta: string;
      vigente_hasta: string | null;
    }>();
  let usuarioId: number;
  const marcar = (id: number) =>
    db
      .prepare(
        "UPDATE invitaciones SET estado = 'aceptada', usada = ?, usuario_id = ? WHERE id = ? AND estado = 'pendiente'",
      )
      .bind(ahora, id, i.id);
  if (existente) {
    if (!(await verifyPassword(String(b.password ?? ''), existente.password_hash, existente.password_salt)))
      return fallo(401, 'Contraseña incorrecta');
    if (existente.tecnica || existente.estado_cuenta !== 'activa' || (existente.vigente_hasta ?? '9') <= ahora)
      return fallo(409, 'Tu cuenta no está activa: habla con quien administra tu organización');
    usuarioId = existente.id;
    const [marcada] = await db.batch([
      marcar(usuarioId),
      db
        .prepare(
          `INSERT INTO relaciones (usuario_id, organizacion_id, rol, hasta, responsable_id)
           SELECT ?, ?, ?, ?, ? WHERE changes() > 0
           ON CONFLICT (usuario_id, organizacion_id) DO UPDATE SET rol = excluded.rol, hasta = excluded.hasta,
             responsable_id = excluded.responsable_id, estado = 'activa', desde = datetime('now'), baja = NULL,
             motivo_baja = ''`,
        )
        .bind(usuarioId, i.organizacion_id, i.rol, i.hasta, i.responsable_id),
    ]);
    if (!marcada?.meta.changes) fail(400, 'Esta invitación ya se ha usado');
  } else {
    const nombre = nombrePersona(b.nombre, 'tu nombre');
    const password = checkPassword(b.password);
    // Primero se reserva la invitación, así no se crean dos cuentas con el mismo código.
    const reservada = await db
      .prepare("UPDATE invitaciones SET estado = 'aceptada', usada = ? WHERE id = ? AND estado = 'pendiente'")
      .bind(ahora, i.id)
      .run();
    if (!reservada.meta.changes) fail(400, 'Esta invitación ya se ha usado');
    usuarioId = await crearPersona(db, {
      organizacion_id: i.organizacion_id,
      nombre,
      email: i.email.toLowerCase(),
      password,
      rol: i.rol,
      especialidad: i.rol === 'tecnico' || i.rol === 'operador' ? 'general' : '',
      contrasenaTemporal: false,
      tipologia: i.tipologia,
      vigente_hasta: i.hasta,
      responsable_id: i.responsable_id,
    });
    await db.prepare('UPDATE invitaciones SET usuario_id = ? WHERE id = ?').bind(usuarioId, i.id).run();
  }
  await sentenciaAuditoria(db, {
    organizacion_id: i.organizacion_id,
    usuario_id: usuarioId,
    accion: 'invitacion.aceptada',
    modulo: 'usuarios',
    objeto: `invitacion:${i.id}`,
    detalle: existente ? 'Cuenta que ya existía: nueva relación' : 'Cuenta nueva',
    correlacion: c.get('correlacion') ?? '',
  }).run();
  await abrirSesion(c, usuarioId);
  ponerCookieOrganizacion(c, i.organizacion_id);
  return reply<'postInvitacionesAceptar'>(c, { ok: true });
});

// ── Cuentas técnicas ──────────────────────────────────────────────────────────────────────────────────────────

identidad.get('/cuentas-tecnicas', async (c) => {
  requirePermiso(c, 'usuarios.gestionar');
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.nombre, u.finalidad, r.rol, u.responsable_id, x.nombre AS responsable, u.estado_cuenta,
       (SELECT MAX(k.creado) FROM credenciales_tecnicas k WHERE k.usuario_id = u.id AND k.revocada IS NULL)
         AS credencial_desde, u.ultima_conexion
     FROM usuarios u JOIN relaciones r ON r.usuario_id = u.id AND r.organizacion_id = u.organizacion_id
     LEFT JOIN usuarios x ON x.id = u.responsable_id
     WHERE u.tecnica = 1 AND u.organizacion_id = ? ORDER BY u.estado_cuenta = 'baja', u.nombre`,
  )
    .bind(orgDe(c.get('user')))
    .all<OpResponse<'getCuentasTecnicas'>[number]>();
  return reply<'getCuentasTecnicas'>(c, results);
});

/** Una credencial nueva para la cuenta: revoca la anterior de esa cuenta y no toca ninguna otra. */
async function nuevaCredencial(db: D1Database, usuarioId: number): Promise<string> {
  const credencial = randomHex(32);
  const ahora = nowStamp();
  await db.batch([
    db
      .prepare('UPDATE credenciales_tecnicas SET revocada = ? WHERE usuario_id = ? AND revocada IS NULL')
      .bind(ahora, usuarioId),
    db
      .prepare('INSERT INTO credenciales_tecnicas (usuario_id, token_hash) VALUES (?, ?)')
      .bind(usuarioId, await sha256(credencial)),
  ]);
  return credencial;
}

/**
 * Una cuenta técnica es independiente de las personales: su finalidad, su responsable (una persona activa de aquí)
 * y su rol, con permisos que tiene quien la crea. No tiene contraseña: entra con su credencial.
 */
identidad.post('/cuentas-tecnicas', async (c) => {
  requirePermiso(c, 'usuarios.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postCuentasTecnicas'>(c);
  const rol = oneOf(b.rol, ROLES, 'Rol');
  comprobarRolQueSeDa(u, rol);
  const responsable_id = optionalId(b.responsable_id, 'Responsable') ?? fail(400, 'Falta el responsable');
  await comprobarResponsable(db, org, responsable_id);
  await comprobarCuotaAlta(db, org, 'cuentas_tecnicas', nowStamp().slice(0, 10));
  const { hash } = await hashPassword(randomHex(32));
  const id = await crearPersona(db, {
    organizacion_id: org,
    nombre: text(b.nombre, 'el nombre', 100),
    // No es un email de verdad: solo para que la cuenta tenga un identificador único. No sirve para entrar.
    email: `tecnica-${randomHex(8)}@cuentas-tecnicas.invalid`,
    password: hash,
    rol,
    especialidad: '',
    contrasenaTemporal: false,
    tipologia: TIPOLOGIA_TECNICA,
    responsable_id,
    tecnica: true,
    finalidad: text(b.finalidad, 'la finalidad', 300),
  });
  const credencial = await nuevaCredencial(db, id);
  await auditar(c, {
    accion: 'cuenta_tecnica.alta',
    modulo: 'usuarios',
    objeto: `usuario:${id}`,
    detalle: `Rol ${rol}`,
  }).run();
  return reply<'postCuentasTecnicas'>(c, { id, credencial }, 201);
});

identidad.post('/cuentas-tecnicas/:id/rotar', async (c) => {
  requirePermiso(c, 'usuarios.gestionar');
  const db = c.env.DB;
  const p = (await buscarPersona(db, param(c), orgDe(c.get('user')))) ?? fail(404, 'Esa cuenta no existe');
  if (!p.tecnica || !p.principal) fail(404, 'Esa cuenta técnica no existe');
  if (p.estado_cuenta === 'baja') fail(409, 'Esa cuenta está de baja');
  const credencial = await nuevaCredencial(db, p.id);
  await auditar(c, { accion: 'cuenta_tecnica.rotada', modulo: 'usuarios', objeto: `usuario:${p.id}` }).run();
  return reply<'postCuentasTecnicasByIdRotar'>(c, { id: p.id, credencial });
});

// ── Delegaciones ──────────────────────────────────────────────────────────────────────────────────────────────

/** Lo que la persona puede delegar en la organización en la que trabaja (mismo cálculo que cada petición). */
async function puedeDelegar(c: C): Promise<Permiso[]> {
  const u = c.get('user');
  if (u.tecnica || u.soporte || !u.org) return [];
  const r = await simularPermisos(c.env.DB, u, u.org.id, nowStamp());
  return r?.acceso ? delegables(r.evaluacion) : [];
}

identidad.get('/delegaciones/delegables', async (c) => reply<'getDelegacionesDelegables'>(c, await puedeDelegar(c)));

identidad.get('/delegaciones/personas', async (c) => {
  const u = c.get('user');
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.nombre FROM relaciones r JOIN usuarios u ON u.id = r.usuario_id
     WHERE r.organizacion_id = ? AND r.estado = 'activa' AND (r.hasta IS NULL OR r.hasta > ?)
       AND u.activo = 1 AND u.tecnica = 0 AND u.id <> ? ORDER BY u.nombre`,
  )
    .bind(orgDe(u), nowStamp(), u.id)
    .all<{ id: number; nombre: string }>();
  return reply<'getDelegacionesPersonas'>(c, u.tecnica || u.soporte ? [] : results);
});

identidad.get('/delegaciones', async (c) => {
  const u = c.get('user');
  const todas = tiene(u, 'usuarios.gestionar');
  const ahora = nowStamp();
  const { results } = await c.env.DB.prepare(
    `SELECT d.id, d.otorgante_id, o.nombre AS otorgante, d.beneficiario_id, b.nombre AS beneficiario, d.permisos,
       d.motivo, d.desde, d.hasta, d.revocada
     FROM delegaciones d JOIN usuarios o ON o.id = d.otorgante_id JOIN usuarios b ON b.id = d.beneficiario_id
     WHERE d.organizacion_id = ? AND (? = 1 OR d.otorgante_id = ? OR d.beneficiario_id = ?)
     ORDER BY d.revocada IS NOT NULL, d.hasta DESC`,
  )
    .bind(orgDe(u), todas ? 1 : 0, u.id, u.id)
    .all<{
      id: number;
      otorgante_id: number;
      otorgante: string;
      beneficiario_id: number;
      beneficiario: string;
      permisos: string;
      motivo: string;
      desde: string;
      hasta: string;
      revocada: string | null;
    }>();
  return reply<'getDelegaciones'>(
    c,
    results.map((d) => ({
      ...d,
      permisos: d.permisos.split(',').filter(esPermiso),
      vigente: d.revocada === null && d.desde <= ahora && d.hasta > ahora,
    })),
  );
});

/**
 * Delegar permisos en otra persona de la organización, por un tiempo y con un motivo. Solo lo que quien delega tiene
 * aquí por su rol o por sus permisos propios, nunca la administración, y nunca a sí mismo ni a una cuenta técnica.
 */
identidad.post('/delegaciones', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  if (u.tecnica) fail(403, 'Una cuenta técnica no delega');
  const b = await readOpBody<'postDelegaciones'>(c);
  const beneficiarioId = optionalId(b.beneficiario_id, 'Persona') ?? fail(400, 'Elige en quién delegas');
  if (beneficiarioId === u.id) fail(400, 'No puedes delegar en ti mismo');
  const beneficiario = await buscarPersona(db, beneficiarioId, org);
  if (!beneficiario || beneficiario.tecnica || beneficiario.estado_cuenta !== 'activa')
    fail(400, 'Solo se delega en una persona activa de esta organización');
  if (!Array.isArray(b.permisos) || b.permisos.some((p) => !esPermiso(p))) fail(400, 'Permisos no válidos');
  const permisos = [...new Set(b.permisos)] as Permiso[];
  comprobarDelegacion(permisos, await puedeDelegar(c));
  const motivo = text(b.motivo, 'el motivo', 300);
  const ahora = nowStamp();
  const desde = caducidad(b.desde, 'Desde') ?? ahora;
  const hasta = caducidad(b.hasta, 'Hasta') ?? fail(400, 'Falta hasta cuándo');
  if (hasta <= ahora || hasta <= desde) fail(400, 'La fecha de fin tiene que ser futura y posterior al inicio');
  if (hasta > enDias(DIAS_MAXIMOS_DELEGACION))
    fail(400, `Una delegación dura como mucho ${DIAS_MAXIMOS_DELEGACION} días`);
  const fila = await db
    .prepare(
      `INSERT INTO delegaciones (organizacion_id, otorgante_id, beneficiario_id, permisos, motivo, desde, hasta)
       VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(org, u.id, beneficiarioId, permisos.join(','), motivo, desde, hasta)
    .first<{ id: number }>();
  await auditar(c, {
    accion: 'delegacion.alta',
    modulo: 'usuarios',
    objeto: `delegacion:${fila!.id}`,
    detalle: `A la persona ${beneficiarioId}: ${permisos.join(', ')} hasta ${hasta}`,
    motivo,
  }).run();
  return reply<'postDelegaciones'>(c, { id: fila!.id }, 201);
});

identidad.post('/delegaciones/:id/revocar', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const id = param(c);
  const d = await db
    .prepare('SELECT otorgante_id, revocada FROM delegaciones WHERE id = ? AND organizacion_id = ?')
    .bind(id, orgDe(u))
    .first<{ otorgante_id: number; revocada: string | null }>();
  if (!d || (d.otorgante_id !== u.id && !tiene(u, 'usuarios.gestionar'))) fail(404, 'Esa delegación no existe');
  if (d.revocada) fail(409, 'Ya está revocada');
  await db.batch([
    db.prepare('UPDATE delegaciones SET revocada = ?, revocada_por = ? WHERE id = ?').bind(nowStamp(), u.id, id),
    auditar(c, { accion: 'delegacion.revocada', modulo: 'usuarios', objeto: `delegacion:${id}` }),
  ]);
  return reply<'postDelegacionesByIdRevocar'>(c, { ok: true });
});
