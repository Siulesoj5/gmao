import { Hono } from 'hono';
import { comprobarCuotaAlta } from '../../derechos/infra/repo.ts';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos, orgDe, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { diferencias } from '../../../shared/cambios.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  caducidad,
  isoDate,
  nowStamp,
  optionalEmail,
  optionalId,
  oneOf,
  optionalNumber,
  optionalPhone,
  optionalText,
  param,
  text,
  nombrePersona,
} from '../../../shared/http.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { costeHora } from '../../costes/domain/coste.ts';
import { sentenciasTarifa } from '../../costes/infra/tarifas-persona.ts';
import { dentroDe } from '../../organizaciones/domain/arbol.ts';
import { LO_QUE_VALE } from '../../habilitaciones/infra/consultas.ts';
import { quitarSegundoFactor } from '../../sesion/infra/segundo-factor.ts';
import { comprobarEspecialidad } from '../../maestros/infra/http.ts';
import { rolPropioAsignable } from '../../roles/infra/http.ts';
import { comprobarEscritura, ocultar } from '../../restricciones/domain/reglas.ts';
import { limites } from '../../restricciones/infra/http.ts';
import { comprobarCambio, llevaEspecialidad } from '../domain/cambios.ts';
import { checkEmail, checkPassword } from '../domain/credenciales.ts';
import {
  comprobarEstadoCuenta,
  comprobarExterno,
  ESTADOS_CUENTA,
  TIPOLOGIA_TECNICA,
} from '../../identidad/domain/reglas.ts';
import { type Especialidad, esPermiso, esRol, ROLES, type Rol } from '../domain/roles.ts';
import { actualizarPersona, buscarPersona, crearPersona, listarPersonas, ponerContrasenaTemporal } from './d1-repo.ts';

/**
 * Gestión de las personas de la organización en la que se trabaja y de sus parámetros, habilitaciones, permisos
 * propios y máquinas: quien tiene `usuarios.gestionar` allí. Se monta en /api/usuarios.
 */
export const usuarios = new Hono<AppEnv>();
usuarios.use('*', conPermiso('usuarios.gestionar'));

/** La especialidad sale de la tabla maestra; si el rol no lleva, se queda vacía. Por defecto, «general». */
async function especialidadPara(db: D1Database, rol: Rol, valor: unknown, actual?: string): Promise<Especialidad> {
  if (!llevaEspecialidad(rol)) return '';
  return (await comprobarEspecialidad(db, valor ?? 'general', actual)) || 'general';
}

/** Coste por hora y horas por semana (para el plan): datos de la persona, comunes a sus organizaciones. */
const parametros = (b: Record<string, unknown>) => ({
  coste_hora: optionalNumber(b.coste_hora, 'Coste por hora', 0, 1000),
  horas_semana: optionalNumber(b.horas_semana, 'Horas por semana', 0, 80) ?? 40,
});

/** La ficha profesional en la organización en la que se trabaja: no toca la de sus otras organizaciones. */
const ficha = (b: Record<string, unknown>) => ({
  telefono: optionalPhone(b.telefono),
  puesto: optionalText(b.puesto, 120),
  email_contacto: optionalEmail(b.email_contacto, 200, 'El email de contacto'),
  funciones: optionalText(b.funciones, 1000),
  notas: optionalText(b.notas, 2000),
});

/** La tipología tiene que existir en la tabla maestra y estar activa. No da ningún permiso. */
async function comprobarTipologia(db: D1Database, v: unknown): Promise<string> {
  const codigo = text(v, 'la tipología', 20);
  if (!(await db.prepare('SELECT 1 FROM tipologias_usuario WHERE codigo = ? AND activo = 1').bind(codigo).first()))
    fail(400, 'Esa tipología no existe');
  return codigo;
}

/** El responsable de una cuenta tiene que ser una persona con relación activa con la organización. */
async function comprobarResponsableCuenta(db: D1Database, org: number, id: number | null): Promise<void> {
  if (id !== null && !(await buscarPersona(db, id, org)))
    fail(400, 'El responsable tiene que ser una persona de esta organización');
}

usuarios.get('/', async (c) => {
  const [filas, l] = await Promise.all([
    listarPersonas(c.env.DB, orgDe(c.get('user'))),
    limites(c.env.DB, c.get('user'), 'personas'),
  ]);
  return reply<'getUsuarios'>(c, ocultar('personas', filas, l));
});

/**
 * La organización a la que se pasa a una persona tiene que ser la actual o una que cuelgue de ella (no se puede
 * mandar a alguien a una organización que no se administra).
 */
async function comprobarOrganizacionDestino(db: D1Database, u: SessionUser, destino: number): Promise<void> {
  const { results } = await db
    .prepare('SELECT id, padre_id FROM organizaciones')
    .all<{ id: number; padre_id: number | null }>();
  if (!results.some((o) => o.id === destino) || !dentroDe(results, destino, orgDe(u)))
    fail(400, 'Solo se puede pasar a la organización actual o a una de las que cuelgan de ella');
}

/**
 * Alta con contraseña temporal: la persona la cambia la primera vez que entra. El personal externo necesita una fecha
 * de fin de acceso y un responsable; a partir de esa fecha la cuenta deja de entrar sola.
 */
usuarios.post('/', async (c) => {
  const b = await readOpBody<'postUsuarios'>(c);
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const rol = oneOf(b.rol, ROLES, 'Rol');
  const tipologia = b.tipologia === undefined ? 'interno' : await comprobarTipologia(db, b.tipologia);
  if (tipologia === TIPOLOGIA_TECNICA) fail(400, 'Las cuentas técnicas se crean desde «Cuentas técnicas»');
  const vigente_hasta = caducidad(b.vigente_hasta, 'Fin de acceso');
  const responsable_id = optionalId(b.responsable_id, 'Responsable');
  comprobarExterno({ tipologia, vigente_hasta, responsable_id }, nowStamp());
  await comprobarResponsableCuenta(db, org, responsable_id);
  const f = ficha(b);
  // Un campo restringido (ADR 0031) solo llega vacío de quien no lo puede cambiar.
  const p = comprobarEscritura('personas', parametros(b), null, await limites(db, c.get('user'), 'personas'));
  await comprobarCuotaAlta(db, org, 'personas', nowStamp().slice(0, 10));
  const id = await crearPersona(db, {
    organizacion_id: org,
    nombre: nombrePersona(b.nombre),
    email: checkEmail(b.email),
    password: checkPassword(b.password),
    rol,
    especialidad: await especialidadPara(db, rol, b.especialidad),
    contrasenaTemporal: true,
    tipologia,
    vigente_hasta,
    responsable_id,
    telefono: f.telefono,
    puesto: f.puesto,
    notas: f.notas,
    ...p,
  });
  if (f.email_contacto || f.funciones)
    await actualizarPersona(db, id, {}, { org, cols: { email_contacto: f.email_contacto, funciones: f.funciones } });
  await auditar(c, {
    accion: 'usuario.alta',
    objeto: `usuario:${id}`,
    detalle: `Rol ${rol}, tipología ${tipologia}`,
  }).run();
  return reply<'postUsuarios'>(c, { id }, 201);
});

const SOLO_PRINCIPAL = 'Eso es de su cuenta: lo cambia quien administra su organización principal';

/**
 * Cambiar a una persona. Lo de su relación con la organización en la que se trabaja (rol aquí, vigencia y ficha
 * profesional) lo cambia quien gestiona las personas aquí; lo de su cuenta (nombre, email, estado, tipología…) solo
 * quien administra su organización principal.
 */
usuarios.patch('/:id', async (c) => {
  const id = param(c);
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const actual = (await buscarPersona(db, id, org)) ?? fail(404, 'Esa persona no existe');
  const principal = actual.principal === 1;
  const b = await readOpBody<'patchUsuariosById'>(c);
  let rol = b.rol === undefined ? undefined : esRol(b.rol) ? b.rol : fail(400, 'Rol no válido');
  // Un rol propio (ADR 0030) va con su plantilla como rol; cambiar el rol sin decir otro quita el rol propio.
  let rolPropio: number | null | undefined = rol === undefined ? undefined : null;
  if (b.rol_propio_id !== undefined && b.rol_propio_id !== null) {
    if (id === u.id) fail(400, 'No puedes cambiarte tu propio rol');
    const rp = await rolPropioAsignable(db, u, Number(b.rol_propio_id));
    if (rol !== undefined && rol !== rp.plantilla)
      fail(400, `El rol propio «${rp.nombre}» parte de otro rol: no se dan los dos a la vez`);
    rol = rp.plantilla;
    rolPropio = rp.id;
  } else if (b.rol_propio_id === null) rolPropio = null;
  const activo = b.activo === undefined ? undefined : Boolean(b.activo);
  comprobarCambio({ rol, activo }, { propio: id === u.id });
  const cuenta: Parameters<typeof actualizarPersona>[2] = {};
  const relacion: NonNullable<Parameters<typeof actualizarPersona>[3]>['cols'] = {};
  const deCuenta = ['nombre', 'email', 'activo', 'especialidad', 'coste_hora', 'horas_semana', 'organizacion_id'];
  const deCuentaNuevos = ['tipologia', 'vigente_hasta', 'responsable_id'];
  if (!principal && [...deCuenta, ...deCuentaNuevos].some((k) => (b as Record<string, unknown>)[k] !== undefined))
    fail(403, SOLO_PRINCIPAL);
  if (b.nombre !== undefined) {
    // El que ya estaba guardado se respeta, y el de una cuenta técnica puede llevar números.
    const libre = actual.tecnica || b.nombre === actual.nombre;
    cuenta.nombre = libre ? text(b.nombre, 'el nombre', 100) : nombrePersona(b.nombre);
  }
  if (b.email !== undefined) {
    const email = checkEmail(b.email);
    if (await db.prepare('SELECT 1 FROM usuarios WHERE lower(email) = ? AND id != ?').bind(email, id).first()) {
      fail(409, 'Ya hay una persona con ese email');
    }
    cuenta.email = email;
  }
  if (rol !== undefined) {
    // El rol de la relación principal está también en la cuenta (la base de datos copia uno en otro).
    if (principal) cuenta.rol = rol;
    else relacion.rol = rol;
  }
  if (rolPropio !== undefined) relacion.rol_propio_id = rolPropio;
  if (activo !== undefined) {
    if (actual.estado_cuenta === 'baja') fail(409, 'Una cuenta dada de baja no se reactiva');
    cuenta.activo = activo ? 1 : 0;
    cuenta.estado_cuenta = activo ? 'activa' : 'suspendida';
  }
  const rolFinal = rol ?? actual.rol;
  if (principal && (b.especialidad !== undefined || rol !== undefined)) {
    cuenta.especialidad = await especialidadPara(
      db,
      rolFinal,
      b.especialidad ?? (actual.especialidad || undefined),
      actual.especialidad,
    );
  }
  const p = parametros(b);
  if (b.coste_hora !== undefined)
    p.coste_hora = comprobarEscritura(
      'personas',
      { coste_hora: p.coste_hora },
      { coste_hora: actual.coste_hora },
      await limites(db, u, 'personas'),
    ).coste_hora;
  for (const k of ['coste_hora', 'horas_semana'] as const)
    if (b[k] !== undefined && p[k] !== actual[k]) cuenta[k] = p[k];
  const f = ficha(b);
  for (const k of ['telefono', 'puesto', 'email_contacto', 'funciones', 'notas'] as const)
    if (b[k] !== undefined) relacion[k] = f[k];
  if (b.relacion_hasta !== undefined) {
    if (principal) fail(400, 'La relación principal no caduca: pon la fecha de fin de acceso de la cuenta');
    const hasta = caducidad(b.relacion_hasta, 'Fin de la relación');
    if (hasta !== null && hasta <= nowStamp()) fail(400, 'La fecha de fin de la relación tiene que ser futura');
    relacion.hasta = hasta;
  }
  if (b.tipologia !== undefined || b.vigente_hasta !== undefined || b.responsable_id !== undefined) {
    const tipologia = b.tipologia === undefined ? actual.tipologia : await comprobarTipologia(db, b.tipologia);
    if ((tipologia === TIPOLOGIA_TECNICA) !== (actual.tecnica === 1))
      fail(400, 'Una cuenta personal no se convierte en técnica, ni al revés');
    const vigente_hasta =
      b.vigente_hasta === undefined ? actual.vigente_hasta : caducidad(b.vigente_hasta, 'Fin de acceso');
    const responsable_id =
      b.responsable_id === undefined ? actual.responsable_id : optionalId(b.responsable_id, 'Responsable');
    comprobarExterno({ tipologia, vigente_hasta, responsable_id }, nowStamp());
    if (b.responsable_id !== undefined) await comprobarResponsableCuenta(db, org, responsable_id);
    if (responsable_id === id) fail(400, 'Nadie es responsable de su propia cuenta');
    cuenta.tipologia = tipologia;
    cuenta.vigente_hasta = vigente_hasta;
    cuenta.responsable_id = responsable_id;
  }
  if (b.organizacion_id !== undefined && b.organizacion_id !== actual.organizacion_id) {
    if (id === u.id) fail(400, 'No puedes cambiarte a ti mismo de organización');
    const destino = Number(b.organizacion_id);
    await comprobarOrganizacionDestino(db, u, destino);
    cuenta.organizacion_id = destino;
  }
  await actualizarPersona(db, id, cuenta, { org, cols: relacion }, u.id);
  const cambios = diferencias(
    actual as unknown as Record<string, unknown>,
    { ...cuenta, ...relacion, rol: rol ?? undefined, relacion_hasta: relacion.hasta },
    CAMPOS_HISTORIAL_PERSONA,
  );
  if (cambios.length)
    await auditar(c, {
      accion: 'usuario.cambio',
      objeto: `usuario:${id}`,
      detalle: cambios.map((x) => x.nombre).join(', '),
      cambios,
    }).run();
  return reply<'patchUsuariosById'>(c, { ok: true });
});

/** Lo que ha costado la hora de una persona, de ahora hacia atrás. Lo que empieza más adelante va primero. */
usuarios.get('/:id/tarifas', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const p = (await buscarPersona(db, param(c), orgDe(u))) ?? fail(404, 'Esa persona no existe');
  const l = await limites(db, u, 'personas');
  if (l.ocultos.includes('coste_hora')) return reply<'getUsuariosByIdTarifas'>(c, { puede: false, tarifas: [] });
  const { results } = await db
    .prepare(
      `SELECT t.id, t.desde, t.coste_hora, t.coste_anual, t.horas_anuales, q.nombre AS creado_por FROM tarifas_persona t
       LEFT JOIN usuarios q ON q.id = t.creado_por
       WHERE t.usuario_id = ? AND t.id = (SELECT MAX(y.id) FROM tarifas_persona y
         WHERE y.usuario_id = t.usuario_id AND y.desde = t.desde)
       ORDER BY t.desde DESC LIMIT 50`,
    )
    .bind(p.id)
    .all<OpResponse<'getUsuariosByIdTarifas'>['tarifas'][number]>();
  return reply<'getUsuariosByIdTarifas'>(c, {
    puede: p.principal === 1 && !l.fijos.includes('coste_hora'),
    tarifas: results,
  });
});

/** Lo que va a costar, o ya costaba, la hora de una persona desde un día. Las horas ya apuntadas no cambian. */
usuarios.post('/:id/tarifas', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const p = (await buscarPersona(db, param(c), orgDe(u))) ?? fail(404, 'Esa persona no existe');
  if (!p.principal) fail(403, SOLO_PRINCIPAL);
  if ((await limites(db, u, 'personas')).fijos.includes('coste_hora'))
    fail(403, '«Coste por hora de una persona» está restringido: no lo puedes cambiar');
  const b = await readOpBody<'postUsuariosByIdTarifas'>(c);
  const desde = isoDate(b.desde) ?? fail(400, 'Falta desde cuándo');
  const anual = optionalNumber(b.coste_anual, 'Coste al año', 1, 1_000_000);
  const horas = optionalNumber(b.horas_anuales, 'Horas al año', 1, 4000);
  if ((anual === null) !== (horas === null)) fail(400, 'Para calcularlo hacen falta el coste y las horas del año');
  const coste =
    anual !== null && horas !== null
      ? costeHora(anual, horas)
      : (optionalNumber(b.coste_hora, 'Coste por hora', 0, 1000) ?? fail(400, 'Falta cuánto cuesta la hora'));
  if (coste > 1000) fail(400, 'Sale más de 1000 € la hora: revisa el coste y las horas del año');
  await db.batch([
    ...sentenciasTarifa(db, p.id, { desde, coste_hora: coste, coste_anual: anual, horas_anuales: horas }, u.id),
    auditar(c, { accion: 'usuario.tarifa', objeto: `usuario:${p.id}`, detalle: `Desde el ${desde}` }),
  ]);
  return reply<'postUsuariosByIdTarifas'>(c, { coste_hora: coste }, 201);
});

/** Contraseña temporal puesta por el administrador (por ejemplo, si se ha olvidado). */
usuarios.post('/:id/contrasena', async (c) => {
  const id = param(c);
  const p = (await buscarPersona(c.env.DB, id, orgDe(c.get('user')))) ?? fail(404, 'Esa persona no existe');
  if (!p.principal) fail(403, SOLO_PRINCIPAL);
  if (p.tecnica) fail(400, 'Una cuenta técnica no tiene contraseña: rota su credencial');
  if (id === c.get('user').id) fail(400, 'Tu propia contraseña se cambia desde tu cuenta');
  const b = await readOpBody<'postUsuariosByIdContrasena'>(c);
  await ponerContrasenaTemporal(c.env.DB, id, checkPassword(b.password));
  return reply<'postUsuariosByIdContrasena'>(c, { ok: true });
});

type Accesos = OpResponse<'getUsuariosByIdAccesos'>;

/** Las habilitaciones, los permisos propios y las máquinas a las que está limitada una persona. */
usuarios.get('/:id/accesos', async (c) => {
  const db = c.env.DB;
  const ahora = nowStamp();
  const org = orgDe(c.get('user'));
  const p = (await buscarPersona(db, param(c), org)) ?? fail(404, 'Esa persona no existe');
  const [habilitaciones, permisos, activos] = await db.batch([
    db
      .prepare(
        `SELECT h.tipo, t.nombre, h.caduca FROM ${LO_QUE_VALE} h JOIN tipos_habilitacion t ON t.codigo = h.tipo
         WHERE h.usuario_id = ? ORDER BY t.nombre`,
      )
      .bind(p.id),
    db
      .prepare(
        `SELECT permiso, concedido, hasta, motivo FROM usuario_permisos WHERE usuario_id = ? AND organizacion_id = ?
         ORDER BY permiso`,
      )
      .bind(p.id, org),
    db
      .prepare(
        `SELECT a.id, a.codigo, a.nombre FROM usuario_activos x JOIN activos a ON a.id = x.activo_id
         WHERE x.usuario_id = ? AND a.organizacion_id = ? ORDER BY a.codigo`,
      )
      .bind(p.id, org),
  ]);
  return reply<'getUsuariosByIdAccesos'>(c, {
    habilitaciones: (habilitaciones?.results ?? []) as Accesos['habilitaciones'],
    permisos: (
      (permisos?.results ?? []) as { permiso: string; concedido: number; hasta: string | null; motivo: string }[]
    )
      .filter((x) => esPermiso(x.permiso))
      .map((x) => ({
        permiso: x.permiso as Accesos['permisos'][number]['permiso'],
        concedido: x.concedido === 1,
        hasta: x.hasta,
        motivo: x.motivo,
        vigente: !x.hasta || x.hasta > ahora,
      })),
    activos: (activos?.results ?? []) as Accesos['activos'],
  });
});

/**
 * Permisos propios: además de los de su rol (concedido) o prohibidos (no concedido; una prohibición prevalece sobre
 * cualquier otra vía). Una concesión puede ser temporal (`hasta`, con un motivo): al caducar deja de valer sin tocar
 * el rol. Solo se conceden permisos que tiene quien los da, y nadie se los cambia a sí mismo. Valen en la organización
 * en la que se trabaja y en las que cuelgan de ella, no en las demás de la persona. Cambiar privilegios queda en la
 * auditoría y avisa a quien administra la organización.
 */
usuarios.put('/:id/permisos', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const p = (await buscarPersona(db, param(c), org)) ?? fail(404, 'Esa persona no existe');
  if (p.id === u.id) fail(400, 'No puedes cambiar tus propios permisos');
  const b = await readOpBody<'putUsuariosByIdPermisos'>(c);
  if (!Array.isArray(b.permisos)) fail(400, 'Falta la lista de permisos');
  const ahora = nowStamp();
  const filas = b.permisos.map((x) => {
    if (!esPermiso(x?.permiso)) fail(400, 'Permiso no válido');
    const hasta = caducidad(x.hasta);
    const motivo = optionalText(x.motivo, 300);
    if (hasta !== null && hasta <= ahora) fail(400, 'La caducidad tiene que ser futura');
    if (hasta !== null && !motivo) fail(400, `Un permiso temporal necesita un motivo («${x.permiso}»)`);
    return { permiso: x.permiso, concedido: x.concedido === true, hasta, motivo };
  });
  for (const x of filas)
    if (x.concedido && !tiene(u, x.permiso)) fail(403, `No puedes conceder «${x.permiso}»: tú no lo tienes`);
  await db.batch([
    db.prepare('DELETE FROM usuario_permisos WHERE usuario_id = ? AND organizacion_id = ?').bind(p.id, org),
    ...filas.map((x) =>
      db
        .prepare(
          `INSERT INTO usuario_permisos (usuario_id, organizacion_id, permiso, concedido, hasta, motivo, concedido_por)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (usuario_id, organizacion_id, permiso) DO UPDATE SET concedido = excluded.concedido,
             hasta = excluded.hasta, motivo = excluded.motivo, concedido_por = excluded.concedido_por`,
        )
        .bind(p.id, org, x.permiso, x.concedido ? 1 : 0, x.hasta, x.motivo, u.id),
    ),
    auditar(c, {
      accion: 'usuario.permisos',
      objeto: `usuario:${p.id}`,
      detalle: `Persona ${p.id}: ${
        filas.map((x) => `${x.concedido ? '+' : '-'}${x.permiso}${x.hasta ? ` hasta ${x.hasta}` : ''}`).join(' ') ||
        'sin permisos propios'
      }`,
      motivo: filas
        .map((x) => x.motivo)
        .filter(Boolean)
        .join('; '),
    }),
    ...sentenciasNotificar(db, {
      para: 'organizaciones.gestionar',
      tipo: 'alarma',
      texto: `${u.nombre} ha cambiado los permisos propios de ${p.nombre}`,
      enlace: '/usuarios',
      organizacion: org,
      salvo: u.id,
    }),
  ]);
  return reply<'putUsuariosByIdPermisos'>(c, { ok: true });
});

/**
 * Quita el segundo factor a quien ha perdido el móvil y los códigos de recuperación: cierra sus sesiones y, al entrar
 * con su contraseña, tendrá que configurarlo otra vez si lo necesita. Nadie se lo quita a sí mismo por aquí.
 */
usuarios.post('/:id/segundo-factor/restablecer', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const p = (await buscarPersona(db, param(c), orgDe(u))) ?? fail(404, 'Esa persona no existe');
  if (!p.principal) fail(403, SOLO_PRINCIPAL);
  if (p.id === u.id) fail(400, 'El tuyo se cambia desde tu cuenta');
  const b = await readOpBody<'postUsuariosByIdSegundoFactorRestablecer'>(c);
  const motivo = text(b.motivo, 'el motivo', 300);
  if (!(await db.prepare('SELECT 1 FROM segundo_factor WHERE usuario_id = ?').bind(p.id).first()))
    fail(409, 'Esa persona no tiene segundo factor');
  await db.batch([
    ...quitarSegundoFactor(db, p.id),
    db.prepare('DELETE FROM sesiones WHERE usuario_id = ?').bind(p.id),
    auditar(c, { accion: 'segundo_factor.restablecido', modulo: 'sesion', objeto: `usuario:${p.id}`, motivo }),
    ...sentenciasNotificar(db, {
      para: 'organizaciones.gestionar',
      tipo: 'alarma',
      texto: `${u.nombre} ha restablecido el segundo factor de ${p.nombre}`,
      enlace: '/usuarios',
      organizacion: orgDe(u),
      salvo: u.id,
    }),
  ]);
  return reply<'postUsuariosByIdSegundoFactorRestablecer'>(c, { ok: true });
});

/** Cierra todas las sesiones abiertas de una persona (por ejemplo, si ha perdido el móvil). Queda en la auditoría. */
usuarios.post('/:id/cerrar-sesiones', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const p = (await buscarPersona(db, param(c), orgDe(u))) ?? fail(404, 'Esa persona no existe');
  if (!p.principal) fail(403, SOLO_PRINCIPAL);
  const [borradas] = await db.batch([
    db.prepare('DELETE FROM sesiones WHERE usuario_id = ?').bind(p.id),
    auditar(c, { accion: 'usuario.sesiones_cerradas', modulo: 'sesion', objeto: `usuario:${p.id}` }),
  ]);
  return reply<'postUsuariosByIdCerrarSesiones'>(c, { ok: true, cerradas: Number(borradas?.meta.changes ?? 0) });
});

/**
 * Permisos por activo: las máquinas con las que trabaja la persona en esta organización. Lista vacía: todas las de la
 * organización. No toca las limitaciones que tenga en otras.
 */
usuarios.put('/:id/activos', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const p = (await buscarPersona(db, param(c), orgDe(u))) ?? fail(404, 'Esa persona no existe');
  const b = await readOpBody<'putUsuariosByIdActivos'>(c);
  if (!Array.isArray(b.activos)) fail(400, 'Falta la lista de máquinas');
  const ids = [...new Set(b.activos.map(Number))];
  if (ids.some((n) => !Number.isInteger(n) || n <= 0) || ids.length > 500) fail(400, 'Máquinas no válidas');
  if (ids.length) {
    const { results } = await db
      .prepare(`SELECT a.id FROM activos a WHERE a.id IN (${ids.map(() => '?').join(', ')}) AND ${filtroActivos(u)}`)
      .bind(...ids)
      .all();
    if (results.length !== ids.length) fail(400, 'Alguna máquina no existe');
  }
  await db.batch([
    db
      .prepare(
        'DELETE FROM usuario_activos WHERE usuario_id = ? AND activo_id IN (SELECT id FROM activos WHERE organizacion_id = ?)',
      )
      .bind(p.id, orgDe(u)),
    ...ids.map((a) => db.prepare('INSERT INTO usuario_activos (usuario_id, activo_id) VALUES (?, ?)').bind(p.id, a)),
    auditar(c, {
      objeto: `usuario:${p.id}`,
      accion: 'usuario.activos',
      detalle: `Persona ${p.id}: ${ids.length ? ids.join(', ') : 'todas las máquinas'}`,
    }),
  ]);
  return reply<'putUsuariosByIdActivos'>(c, { ok: true });
});

/** Las relaciones de la persona con las organizaciones que administra quien pregunta (las demás no se enseñan). */
usuarios.get('/:id/relaciones', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const p = (await buscarPersona(db, param(c), orgDe(u))) ?? fail(404, 'Esa persona no existe');
  const ids = u.administra.length ? u.administra : [orgDe(u)];
  const { results } = await db
    .prepare(
      `SELECT r.organizacion_id, o.nombre AS organizacion, r.rol, r.estado, r.desde, r.hasta, r.baja, r.motivo_baja,
         (r.organizacion_id = ?) AS principal
       FROM relaciones r JOIN organizaciones o ON o.id = r.organizacion_id
       WHERE r.usuario_id = ? AND r.organizacion_id IN (${ids.map((x) => Math.trunc(x) || 0).join(', ')})
       ORDER BY r.estado, o.nombre`,
    )
    .bind(p.organizacion_id, p.id)
    .all();
  return reply<'getUsuariosByIdRelaciones'>(c, results as OpResponse<'getUsuariosByIdRelaciones'>);
});

/**
 * Termina la relación de la persona con la organización en la que se trabaja: deja de tener rol, permisos propios,
 * limitaciones, alcances y delegaciones aquí. No borra a la persona ni toca sus otras relaciones. La relación
 * principal no se termina así: se da de baja la cuenta o se la pasa a otra organización.
 */
usuarios.post('/:id/relacion/baja', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const p = (await buscarPersona(db, param(c), org)) ?? fail(404, 'Esa persona no existe');
  if (p.principal) fail(409, 'Es su organización principal: da de baja la cuenta o pásala a otra organización');
  if (p.id === u.id) fail(400, 'No puedes terminar tu propia relación');
  const motivo = text((await readOpBody<'postUsuariosByIdRelacionBaja'>(c)).motivo, 'el motivo', 300);
  const ahora = nowStamp();
  await db.batch([
    db
      .prepare(
        `UPDATE relaciones SET estado = 'baja', baja = ?, motivo_baja = ? WHERE usuario_id = ? AND organizacion_id = ?`,
      )
      .bind(ahora, motivo, p.id, org),
    db.prepare('DELETE FROM usuario_permisos WHERE usuario_id = ? AND organizacion_id = ?').bind(p.id, org),
    db.prepare('DELETE FROM administradores WHERE usuario_id = ? AND organizacion_id = ?').bind(p.id, org),
    db.prepare('DELETE FROM personas_emergencia WHERE usuario_id = ? AND organizacion_id = ?').bind(p.id, org),
    db
      .prepare(
        `UPDATE accesos_emergencia SET terminado = ?1, terminado_por = ?2
         WHERE usuario_id = ?3 AND organizacion_id = ?4 AND terminado IS NULL AND hasta > ?1`,
      )
      .bind(ahora, u.id, p.id, org),
    db
      .prepare(
        'DELETE FROM usuario_activos WHERE usuario_id = ? AND activo_id IN (SELECT id FROM activos WHERE organizacion_id = ?)',
      )
      .bind(p.id, org),
    db
      .prepare(
        `UPDATE delegaciones SET revocada = ?, revocada_por = ?
         WHERE organizacion_id = ? AND revocada IS NULL AND (otorgante_id = ? OR beneficiario_id = ?)`,
      )
      .bind(ahora, u.id, org, p.id, p.id),
    auditar(c, { accion: 'usuario.relacion_baja', objeto: `usuario:${p.id}`, motivo }),
  ]);
  return reply<'postUsuariosByIdRelacionBaja'>(c, { ok: true });
});

/**
 * Cambia el estado de la cuenta: activa, suspendida o bloqueada. Una cuenta que no está activa no entra y pierde sus
 * sesiones al momento. Solo quien administra su organización principal, y nunca la propia.
 */
usuarios.post('/:id/estado', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const p = (await buscarPersona(db, param(c), orgDe(u))) ?? fail(404, 'Esa persona no existe');
  if (!p.principal) fail(403, SOLO_PRINCIPAL);
  if (p.id === u.id) fail(400, 'No puedes cambiar el estado de tu propia cuenta');
  const b = await readOpBody<'postUsuariosByIdEstado'>(c);
  const estado = oneOf(b.estado, ESTADOS_CUENTA, 'Estado');
  const motivo = optionalText(b.motivo, 300);
  comprobarEstadoCuenta(p.estado_cuenta, estado, motivo);
  const stmts = [
    db
      .prepare('UPDATE usuarios SET estado_cuenta = ?, activo = ? WHERE id = ?')
      .bind(estado, estado === 'activa' ? 1 : 0, p.id),
    auditar(c, {
      accion: 'usuario.estado',
      objeto: `usuario:${p.id}`,
      detalle: `${p.estado_cuenta} → ${estado}`,
      motivo,
    }),
  ];
  if (estado !== 'activa') stmts.push(db.prepare('DELETE FROM sesiones WHERE usuario_id = ?').bind(p.id));
  await db.batch(stmts);
  return reply<'postUsuariosByIdEstado'>(c, { ok: true, estado });
});

const ORDENES_ABIERTAS = "('aviso', 'pendiente', 'asignada', 'en_curso', 'en_espera')";

/**
 * Baja controlada de la cuenta: cierra sus sesiones y revoca sus credenciales técnicas, sus relaciones, permisos
 * propios, alcances, limitaciones, delegaciones (dadas y recibidas) y accesos de soporte. La persona no se borra: el
 * historial (órdenes, auditoría, mediciones…) la sigue nombrando. Lo que tenía a su cargo en esta organización (órdenes
 * abiertas, organizaciones y cuentas de las que es responsable) pasa a otra persona; si tiene órdenes abiertas en
 * otras organizaciones, antes hay que pasarlas desde allí.
 */
usuarios.post('/:id/baja', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const p = (await buscarPersona(db, param(c), org)) ?? fail(404, 'Esa persona no existe');
  if (!p.principal) fail(403, SOLO_PRINCIPAL);
  if (p.id === u.id) fail(400, 'No puedes darte de baja a ti mismo');
  const b = await readOpBody<'postUsuariosByIdBaja'>(c);
  const motivo = text(b.motivo, 'el motivo', 300);
  const reasignar = optionalId(b.reasignar_a, 'Persona que se queda con lo suyo');
  if (reasignar === p.id) fail(400, 'Elige a otra persona');
  if (reasignar !== null) {
    const otra = await buscarPersona(db, reasignar, org);
    if (!otra || otra.estado_cuenta !== 'activa')
      fail(400, 'La persona que se queda con lo suyo tiene que estar activa aquí');
  }
  const cuenta = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM ordenes o JOIN activos a ON a.id = o.activo_id
            WHERE o.asignado_id = ?1 AND o.estado IN ${ORDENES_ABIERTAS} AND a.organizacion_id = ?2) AS aqui,
         (SELECT COUNT(*) FROM ordenes o JOIN activos a ON a.id = o.activo_id
            WHERE o.asignado_id = ?1 AND o.estado IN ${ORDENES_ABIERTAS} AND a.organizacion_id <> ?2) AS fuera,
         (SELECT COUNT(*) FROM organizaciones WHERE responsable_id = ?1) +
         (SELECT COUNT(*) FROM usuarios WHERE responsable_id = ?1 AND estado_cuenta <> 'baja') AS responsable`,
    )
    .bind(p.id, org)
    .first<{ aqui: number; fuera: number; responsable: number }>();
  if (cuenta!.fuera > 0)
    fail(409, `Tiene ${cuenta!.fuera} órdenes abiertas en otras organizaciones: pásalas antes desde allí`);
  if ((cuenta!.aqui > 0 || cuenta!.responsable > 0) && reasignar === null)
    fail(409, 'Tiene órdenes abiertas o cosas a su cargo: elige quién se queda con ellas');
  const ahora = nowStamp();
  const stmts: D1PreparedStatement[] = [
    db.prepare("UPDATE usuarios SET estado_cuenta = 'baja', activo = 0, baja = ? WHERE id = ?").bind(ahora, p.id),
    db.prepare('DELETE FROM sesiones WHERE usuario_id = ?').bind(p.id),
    db
      .prepare('UPDATE credenciales_tecnicas SET revocada = ? WHERE usuario_id = ? AND revocada IS NULL')
      .bind(ahora, p.id),
    db
      .prepare(
        "UPDATE relaciones SET estado = 'baja', baja = ?, motivo_baja = ? WHERE usuario_id = ? AND estado = 'activa'",
      )
      .bind(ahora, motivo, p.id),
    db.prepare('DELETE FROM usuario_permisos WHERE usuario_id = ?').bind(p.id),
    db.prepare('DELETE FROM administradores WHERE usuario_id = ?').bind(p.id),
    db.prepare('DELETE FROM personas_emergencia WHERE usuario_id = ?').bind(p.id),
    db
      .prepare(
        `UPDATE accesos_emergencia SET terminado = ?1, terminado_por = ?2
         WHERE usuario_id = ?3 AND terminado IS NULL AND hasta > ?1`,
      )
      .bind(ahora, u.id, p.id),
    db.prepare('DELETE FROM usuario_activos WHERE usuario_id = ?').bind(p.id),
    db
      .prepare(
        `UPDATE delegaciones SET revocada = ?, revocada_por = ?
         WHERE revocada IS NULL AND (otorgante_id = ? OR beneficiario_id = ?)`,
      )
      .bind(ahora, u.id, p.id, p.id),
    db
      .prepare(
        "UPDATE accesos_soporte SET estado = 'revocado', resuelto_por = ?, resuelto = ? WHERE usuario_id = ? AND estado IN ('solicitado', 'autorizado')",
      )
      .bind(u.id, ahora, p.id),
  ];
  if (reasignar !== null)
    stmts.push(
      db
        .prepare(
          `UPDATE ordenes SET asignado_id = ? WHERE asignado_id = ? AND estado IN ${ORDENES_ABIERTAS}
             AND activo_id IN (SELECT id FROM activos WHERE organizacion_id = ?)`,
        )
        .bind(reasignar, p.id, org),
      db.prepare('UPDATE organizaciones SET responsable_id = ? WHERE responsable_id = ?').bind(reasignar, p.id),
      db
        .prepare("UPDATE usuarios SET responsable_id = ? WHERE responsable_id = ? AND estado_cuenta <> 'baja'")
        .bind(reasignar, p.id),
    );
  stmts.push(
    auditar(c, {
      accion: 'usuario.baja',
      objeto: `usuario:${p.id}`,
      detalle: reasignar !== null ? `Lo suyo pasa a la persona ${reasignar}` : '',
      motivo,
    }),
  );
  await db.batch(stmts);
  return reply<'postUsuariosByIdBaja'>(c, { ok: true });
});

/** Los campos de una persona que se apuntan en el historial, con su nombre. */
const CAMPOS_HISTORIAL_PERSONA: Record<string, string> = {
  nombre: 'Nombre',
  email: 'Email',
  rol: 'Rol',
  rol_propio_id: 'Rol propio',
  activo: 'Activa',
  especialidad: 'Especialidad',
  coste_hora: 'Coste por hora',
  horas_semana: 'Horas a la semana',
  organizacion_id: 'Organización principal',
  tipologia: 'Tipología',
  vigente_hasta: 'Fin de acceso',
  responsable_id: 'Responsable',
  telefono: 'Teléfono',
  puesto: 'Puesto',
  email_contacto: 'Email de contacto',
  funciones: 'Funciones',
  notas: 'Notas',
  relacion_hasta: 'Fin de la relación',
};
