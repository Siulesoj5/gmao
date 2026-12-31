import { AMBITOS_ENTORNO, AMBITOS_NO_PRODUCTIVOS } from '../domain/ambitos.ts';
import { comparar, diferencias, leerCambios, sinValores } from '../../../shared/cambios.ts';
import { limites } from '../../restricciones/infra/http.ts';
import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { tiene } from '../../../shared/acceso.ts';
import { sentenciaAuditoriaSiCambio } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  codigoMaestro,
  isoDate,
  nowStamp,
  oneOf,
  optionalId,
  optionalNumber,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { personaActiva } from '../../sesion/infra/d1-repo.ts';
import { relacionadaCon } from '../../usuarios/infra/d1-repo.ts';
import {
  esPermiso,
  ORGANIZACION_CENTRAL,
  type OrigenPermiso,
  type Permiso,
  ROL_NOMBRES,
} from '../../usuarios/domain/roles.ts';
import { ponerCookieOrganizacion } from '../../sesion/infra/sesion.ts';
import { comprobarPadre, dentroDe, ruta } from '../domain/arbol.ts';
import { codigoEnPrueba, comprobarOrigen } from '../domain/copia.ts';
import { comprobarPaso, ESTADOS_ORGANIZACION, PASOS, pideMotivo } from '../domain/estados.ts';
import { comprobarRequisitos, pasosPuestaEnMarcha, preparacion } from '../domain/puesta-en-marcha.ts';
import { datosParaActivar, datosPuestaEnMarcha } from './puesta-en-marcha.ts';
import { faltaParaEliminar } from '../domain/cierre.ts';
import { pasosDe } from './cierre.ts';
import { leerPermisos, simularPermisos } from './contexto.ts';
import { administrada, apunte, auditar, type Fila, todas } from './comun.ts';
import { copiarAPrueba } from './copia.ts';
import { bloqueosQueAlcanzan } from './retencion.ts';

type C = Context<AppEnv>;

/**
 * Administración de las organizaciones: el árbol (grupo › empresa › centro…), sus estados, los módulos y ajustes de
 * cada una (heredables), los administradores con alcance, los entornos de prueba y la auditoría. Cada ruta comprueba
 * que quien llama tiene `organizaciones.gestionar` en la organización que toca. Se monta en /api/organizaciones.
 */
export const organizaciones = new Hono<AppEnv>();

/** Las organizaciones que administra quien llama, con su ruta y los estados a los que pueden pasar. */
organizaciones.get('/', async (c) => {
  const u = c.get('user');
  const filas = await todas(c.env.DB);
  const { results: cuentas } = await c.env.DB.prepare(
    `SELECT o.id, (SELECT COUNT(*) FROM relaciones r JOIN usuarios x ON x.id = r.usuario_id
         WHERE r.organizacion_id = o.id AND r.estado = 'activa' AND x.activo = 1) AS personas,
       (SELECT COUNT(*) FROM activos WHERE organizacion_id = o.id) AS activos
     FROM organizaciones o`,
  ).all<{ id: number; personas: number; activos: number }>();
  return reply<'getOrganizaciones'>(
    c,
    filas
      .filter((o) => u.administra.includes(o.id))
      .map((o) => ({
        id: o.id,
        codigo: o.codigo,
        nombre: o.nombre,
        nivel: o.nivel,
        padre_id: o.padre_id,
        ruta: ruta(filas, o.id),
        estado: o.estado,
        estado_desde: o.estado_desde,
        entorno: o.entorno,
        origen_id: o.origen_id,
        copiado: o.copiado,
        notas: o.notas,
        responsable_id: o.responsable_id,
        version: o.version,
        pasos: [...PASOS[o.estado]],
        pasos_con_motivo: PASOS[o.estado].filter((a) => pideMotivo(o.estado, a)),
        personas: cuentas.find((x) => x.id === o.id)?.personas ?? 0,
        activos: cuentas.find((x) => x.id === o.id)?.activos ?? 0,
      })),
  );
});

async function comprobarNivel(db: D1Database, nivel: string): Promise<void> {
  if (!(await db.prepare('SELECT 1 FROM niveles_organizacion WHERE codigo = ? AND activo = 1').bind(nivel).first()))
    fail(400, 'Ese nivel de organización no existe');
}

/** Una organización nueva, colgando de una que se administra. Empieza «en alta». */
organizaciones.post('/', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const b = await readOpBody<'postOrganizaciones'>(c);
  const padre = optionalId(b.padre_id, 'Organización de arriba');
  const filas = await todas(db);
  if (
    padre === null
      ? !filas.some((o) => o.padre_id === null && u.administra.includes(o.id))
      : !u.administra.includes(padre)
  )
    fail(403, 'Solo se crean organizaciones dentro de una que administras');
  const codigo = codigoMaestro(b.codigo);
  if (filas.some((o) => o.codigo.toUpperCase() === codigo))
    fail(409, `Ya hay una organización con el código ${codigo}`);
  const nivel = optionalText(b.nivel, 20) || 'EMPRESA';
  await comprobarNivel(db, nivel);
  const fila = await db
    .prepare(
      `INSERT INTO organizaciones (codigo, nombre, nivel, padre_id, notas, entorno) VALUES (?, ?, ?, ?, ?, ?)
       RETURNING id, entorno`,
    )
    .bind(
      codigo,
      text(b.nombre, 'el nombre', 120),
      nivel,
      padre,
      optionalText(b.notas, 1000),
      // Lo que cuelga de un entorno de prueba también es de prueba: nunca se mezcla con lo real.
      filas.find((o) => o.id === padre)?.entorno === 'prueba' ? 'prueba' : 'produccion',
    )
    .first<{ id: number; entorno: 'produccion' | 'prueba' }>();
  await auditar(c, fila!, 'organizacion.alta', `${codigo}, colgando de ${padre ?? 'nada'}`).run();
  return reply<'postOrganizaciones'>(c, { id: fila!.id }, 201);
});

/** ¿Puede ser responsable de la organización? Una persona activa de ella, de las que cuelgan o de las de arriba. */
async function comprobarResponsable(db: D1Database, filas: Fila[], org: Fila, id: number): Promise<void> {
  const p = await personaActiva(db, id);
  if (!p || !(dentroDe(filas, p.organizacion_id, org.id) || dentroDe(filas, org.id, p.organizacion_id)))
    fail(400, 'El responsable tiene que ser una persona activa de la organización o de las de arriba');
}

/**
 * Cambia los datos. Con `version` (la que se leyó), si otra persona la ha cambiado entretanto se responde 409 en lugar
 * de pisar su cambio sin avisar.
 */
organizaciones.put('/:id', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const { org, filas } = await administrada(c);
  const b = await readOpBody<'putOrganizacionesById'>(c);
  const version = optionalNumber(b.version, 'Versión', 1, Number.MAX_SAFE_INTEGER);
  const otraVersion = () =>
    fail(409, 'Otra persona ha cambiado esta organización mientras la editabas: vuelve a cargarla y repite el cambio');
  if (version !== null && version !== org.version) otraVersion();
  const padre = b.padre_id === undefined ? org.padre_id : optionalId(b.padre_id, 'Organización de arriba');
  if (padre !== org.padre_id) {
    if (org.id === ORGANIZACION_CENTRAL) fail(400, 'La organización central no cuelga de ninguna otra');
    comprobarPadre(filas, org.id, padre);
    if (padre === null || !u.administra.includes(padre))
      fail(403, 'Solo se mueve debajo de una organización que administras');
  }
  const responsable = b.responsable_id === undefined ? org.responsable_id : optionalId(b.responsable_id, 'Responsable');
  if (responsable !== null && responsable !== org.responsable_id)
    await comprobarResponsable(db, filas, org, responsable);
  const nivel = optionalText(b.nivel, 20) || org.nivel;
  await comprobarNivel(db, nivel);
  const nombre = text(b.nombre, 'el nombre', 120);
  const notas = optionalText(b.notas, 1000);
  const nombreOrg = (id: number | null) => (id === null ? null : (filas.find((o) => o.id === id)?.nombre ?? `#${id}`));
  const personas = [org.responsable_id, responsable].filter((x): x is number => x !== null);
  const nombrePersonas = personas.length
    ? (
        await db
          .prepare(`SELECT id, nombre FROM usuarios WHERE id IN (${personas.map(() => '?').join(', ')})`)
          .bind(...personas)
          .all<{ id: number; nombre: string }>()
      ).results
    : [];
  const persona = (id: number | null) =>
    id === null ? null : (nombrePersonas.find((x) => x.id === id)?.nombre ?? `#${id}`);
  const cambios = diferencias(
    {
      nombre: org.nombre,
      nivel: org.nivel,
      padre: nombreOrg(org.padre_id),
      notas: org.notas,
      responsable: persona(org.responsable_id),
    },
    { nombre, nivel, padre: nombreOrg(padre), notas, responsable: persona(responsable) },
    { nombre: 'Nombre', nivel: 'Nivel', padre: 'Cuelga de', notas: 'Notas', responsable: 'Responsable' },
  );
  const [cambio] = await db.batch([
    db
      .prepare(
        `UPDATE organizaciones SET nombre = ?, nivel = ?, padre_id = ?, notas = ?, responsable_id = ?,
           version = version + 1 WHERE id = ? AND version = ?`,
      )
      .bind(nombre, nivel, padre, notas, responsable, org.id, org.version),
    sentenciaAuditoriaSiCambio(db, {
      ...apunte(
        c,
        org,
        'organizacion.cambio',
        `nivel ${nivel}, colgando de ${padre ?? 'nada'}, responsable ${responsable ?? 'ninguno'}`,
      ),
      cambios,
    }),
  ]);
  if (!cambio?.meta.changes) otraVersion();
  return reply<'putOrganizacionesById'>(c, { ok: true, version: org.version + 1 });
});

/**
 * Cambia el estado. Al eliminarla, se borran los datos personales de su gente (se anonimizan y se dan de baja) y se
 * cierran sus sesiones; el resto queda sin acceso. Nadie elimina la organización a la que pertenece.
 */
organizaciones.post('/:id/estado', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const { org, filas } = await administrada(c);
  const b = await readOpBody<'postOrganizacionesByIdEstado'>(c);
  const estado = oneOf(b.estado, ESTADOS_ORGANIZACION, 'Estado');
  comprobarPaso(org.estado, estado);
  const motivo = optionalText(b.motivo, 300);
  comprobarRequisitos(org.estado, estado, motivo, await datosParaActivar(db, filas, org));
  const stmts: D1PreparedStatement[] = [
    db
      .prepare('UPDATE organizaciones SET estado = ?, estado_desde = ?, version = version + 1 WHERE id = ?')
      .bind(estado, nowStamp(), org.id),
    auditar(c, org, 'organizacion.estado', `${org.estado} → ${estado}${motivo ? `: ${motivo}` : ''}`, motivo),
  ];
  if (estado === 'eliminada') {
    if (dentroDe(filas, u.organizacion_id, org.id)) fail(409, 'No puedes eliminar la organización a la que perteneces');
    // Recién dada de alta (por error) se elimina sin más; una que se ha usado, solo con el cierre terminado.
    if (org.estado === 'archivada') {
      const falta = faltaParaEliminar(await pasosDe(db, org));
      if (falta.length) fail(409, `Para eliminarla falta ${falta.join(', ')}`);
    }
    // Un bloqueo por investigación (suyo o de una de arriba) impide eliminar; el intento queda en la auditoría.
    const bloqueo = await bloqueosQueAlcanzan(db, filas, org.id);
    if (bloqueo) {
      await auditar(c, org, 'organizacion.eliminar_bloqueado', bloqueo, motivo).run();
      fail(409, `No se puede eliminar mientras esté bloqueada: ${bloqueo}`);
    }
    stmts.push(
      db
        .prepare('DELETE FROM sesiones WHERE usuario_id IN (SELECT id FROM usuarios WHERE organizacion_id = ?)')
        .bind(org.id),
      db
        .prepare(
          `UPDATE usuarios SET activo = 0, estado_cuenta = 'baja', nombre = 'Persona eliminada',
             email = 'eliminada-' || id || '@organizacion.invalid',
             telefono = '', puesto = '', notas = '' WHERE organizacion_id = ?`,
        )
        .bind(org.id),
      db
        .prepare(
          `UPDATE relaciones SET estado = 'baja', baja = datetime('now'), telefono = '', puesto = '', notas = '',
             email_contacto = '', funciones = '' WHERE organizacion_id = ?`,
        )
        .bind(org.id),
      db.prepare("UPDATE sugerencias SET texto = '', respuesta = '' WHERE organizacion_id = ?").bind(org.id),
    );
  }
  // Si se reactiva a medio cerrar, el cierre se anula (queda en la auditoría); los accesos revocados no vuelven solos.
  if (estado === 'activa' && (await db.prepare('SELECT 1 FROM cierres WHERE organizacion_id = ?').bind(org.id).first()))
    stmts.push(
      db.prepare('DELETE FROM cierres WHERE organizacion_id = ?').bind(org.id),
      auditar(c, org, 'cierre.anulado', 'Reactivada: el cierre se anula', motivo),
    );
  await db.batch(stmts);
  return reply<'postOrganizacionesByIdEstado'>(c, { ok: true, estado });
});

/**
 * Puesta en marcha: los pasos para dejar lista la organización, cuáles son obligatorios, cuáles están hechos y su
 * estado de preparación. Lo obligatorio es lo mismo que se comprueba al pasarla de «en alta» a prueba o activa.
 */
organizaciones.get('/:id/puesta-en-marcha', async (c) => {
  const { org, filas } = await administrada(c);
  const pasos = pasosPuestaEnMarcha(await datosPuestaEnMarcha(c.env.DB, filas, org));
  return reply<'getOrganizacionesByIdPuestaEnMarcha'>(c, {
    estado: org.estado,
    pasos,
    preparacion: preparacion(pasos),
  });
});

/** Quién administra la organización y con qué permisos (los alcances puestos en ella misma). */
organizaciones.get('/:id/administradores', async (c) => {
  const { org } = await administrada(c);
  const { results } = await c.env.DB.prepare(
    `SELECT a.usuario_id, u.nombre, u.email, a.permisos FROM administradores a JOIN usuarios u ON u.id = a.usuario_id
     WHERE a.organizacion_id = ? ORDER BY u.nombre`,
  )
    .bind(org.id)
    .all<{ usuario_id: number; nombre: string; email: string; permisos: string }>();
  return reply<'getOrganizacionesByIdAdministradores'>(
    c,
    results.map((r) => ({ ...r, permisos: leerPermisos(r.permisos) })),
  );
});

/**
 * Los administradores con alcance en esta organización (y en las que cuelgan de ella). Sustituye a los que había.
 * Solo se dan permisos que tiene quien los da, y nadie se cambia a sí mismo.
 */
organizaciones.put('/:id/administradores', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const { org } = await administrada(c);
  const b = await readOpBody<'putOrganizacionesByIdAdministradores'>(c);
  if (!Array.isArray(b.administradores)) fail(400, 'Falta la lista de administradores');
  const filas = b.administradores.map((a) => {
    const id = optionalId(a?.usuario_id, 'Persona') ?? fail(400, 'Falta la persona');
    const permisos = [...new Set(Array.isArray(a?.permisos) ? a.permisos : [])];
    if (!permisos.length) fail(400, 'Cada administrador necesita al menos un permiso');
    if (!permisos.every(esPermiso)) fail(400, 'Permiso no válido');
    return { id, permisos: permisos as Permiso[] };
  });
  if (filas.some((f) => f.id === u.id)) fail(400, 'No puedes cambiar tu propio alcance');
  for (const f of filas) {
    if (!(await db.prepare('SELECT 1 FROM usuarios WHERE id = ? AND activo = 1').bind(f.id).first()))
      fail(400, 'Esa persona no existe o está de baja');
    for (const p of f.permisos) if (!tiene(u, p)) fail(403, `No puedes dar «${p}»: tú no lo tienes`);
  }
  await db.batch([
    db.prepare('DELETE FROM administradores WHERE organizacion_id = ? AND usuario_id <> ?').bind(org.id, u.id),
    ...filas.map((f) =>
      db
        .prepare('INSERT INTO administradores (usuario_id, organizacion_id, permisos) VALUES (?, ?, ?)')
        .bind(f.id, org.id, f.permisos.join(',')),
    ),
    auditar(c, org, 'organizacion.administradores', filas.map((f) => `${f.id}: ${f.permisos.join(' ')}`).join('; ')),
    // Un cambio de privilegios avisa a quien administra la organización (salvo a quien lo hace).
    ...sentenciasNotificar(db, {
      para: 'organizaciones.gestionar',
      tipo: 'alarma',
      texto: `${u.nombre} ha cambiado los administradores de ${org.nombre}`,
      enlace: '/administracion',
      organizacion: org.id,
      salvo: u.id,
    }),
  ]);
  return reply<'putOrganizacionesByIdAdministradores'>(c, { ok: true });
});

/**
 * Crea un entorno de prueba de la organización y le copia sus datos maestros. Queda al lado de ella en el árbol, en
 * estado «prueba». Los datos van siempre de la real a la de prueba, nunca al revés.
 */
organizaciones.post('/:id/entornos-prueba', async (c) => {
  const db = c.env.DB;
  const { org } = await administrada(c);
  comprobarOrigen(org);
  // Copiar datos de mantenimiento pide poder verlos en la organización de origen: administrarla no basta (por
  // ejemplo, la administración de la plataforma no ve los datos de las organizaciones).
  const propios = await simularPermisos(db, c.get('user'), org.id, nowStamp());
  if (!propios?.permisos.includes('activos.ver'))
    fail(403, 'Para copiar sus datos a un entorno de prueba tienes que poder ver las máquinas de la organización');
  const b = await readOpBody<'postOrganizacionesByIdEntornosPrueba'>(c);
  const ambito = b.ambito === undefined ? 'pruebas' : oneOf(b.ambito, AMBITOS_NO_PRODUCTIVOS, 'Ámbito');
  const nueva = await db
    .prepare(
      `INSERT INTO organizaciones (codigo, nombre, nivel, padre_id, estado, entorno, ambito_entorno, origen_id)
       VALUES (?, ?, ?, ?, 'prueba', 'prueba', ?, ?) RETURNING id`,
    )
    .bind(
      `TMP-${crypto.randomUUID()}`,
      optionalText(b.nombre, 120) || `${org.nombre} (${AMBITOS_ENTORNO[ambito].toLowerCase()})`,
      org.nivel,
      org.padre_id,
      ambito,
      org.id,
    )
    .first<{ id: number }>();
  const id = nueva!.id;
  await db
    .prepare('UPDATE organizaciones SET codigo = ? WHERE id = ?')
    .bind(codigoEnPrueba(org.codigo, id, 20), id)
    .run();
  const copiado = await copiarAPrueba(db, org, { id, entorno: 'prueba', origen_id: org.id });
  await db.batch([
    auditar(
      c,
      org,
      'entorno_prueba.copia',
      `A la organización ${id} (${AMBITOS_ENTORNO[ambito]}): ${JSON.stringify(copiado)}`,
    ),
    auditar(c, { id, entorno: 'prueba' }, 'entorno_prueba.copia', `Desde la organización ${org.id}`),
  ]);
  return reply<'postOrganizacionesByIdEntornosPrueba'>(c, { id, copiado }, 201);
});

/** La organización, si quien llama puede ver su auditoría (la administra o tiene `auditoria.ver` en ella). */
async function auditable(c: C, id = param(c)): Promise<Fila> {
  const u = c.get('user');
  const org = (await todas(c.env.DB)).find((o) => o.id === id);
  if (!org || !(u.audita.includes(id) || u.administra.includes(id))) fail(404, 'Esa organización no existe');
  return org;
}

/**
 * La auditoría de la organización: lo que han hecho sus administradores, los accesos y lo que ha mirado el soporte.
 * Filtros: acción (o su comienzo, «sesion.»), persona, resultado y fechas. Va por páginas, de lo más nuevo a lo más
 * viejo: `antes_de` es el id del último apunte de la página anterior.
 */
organizaciones.get('/:id/auditoria', async (c) => {
  const org = await auditable(c);
  const q = c.req.query();
  const where = ['a.organizacion_id = ?'];
  const binds: (string | number)[] = [org.id];
  const accion = optionalText(q.accion, 60);
  if (accion) {
    where.push(accion.endsWith('.') ? "a.accion LIKE ? ESCAPE '\\'" : 'a.accion = ?');
    binds.push(accion.endsWith('.') ? `${accion.replace(/[%_\\]/g, (m) => `\\${m}`)}%` : accion);
  }
  const usuario = optionalId(q.usuario_id, 'Persona');
  if (usuario !== null) {
    where.push('(a.usuario_id = ? OR a.actuando_por = ?)');
    binds.push(usuario, usuario);
  }
  if (q.resultado) {
    where.push('a.resultado = ?');
    binds.push(oneOf(q.resultado, ['ok', 'denegado', 'error'] as const, 'Resultado'));
  }
  const desde = q.desde ? (isoDate(q.desde) ?? fail(400, 'Desde: fecha no válida')) : null;
  const hasta = q.hasta ? (isoDate(q.hasta) ?? fail(400, 'Hasta: fecha no válida')) : null;
  if (desde) {
    where.push('a.creado >= ?');
    binds.push(desde);
  }
  if (hasta) {
    where.push("a.creado < date(?, '+1 day')");
    binds.push(hasta);
  }
  const objeto = optionalText(q.objeto, 60);
  if (objeto) {
    where.push('a.objeto = ?');
    binds.push(objeto);
  }
  const antes = optionalId(q.antes_de, 'Página');
  if (antes !== null) {
    where.push('a.id < ?');
    binds.push(antes);
  }
  const limite = Math.round(optionalNumber(q.limite, 'Límite', 1, 500) ?? 200);
  const { results } = await c.env.DB.prepare(
    `SELECT a.id, a.creado, a.accion, a.detalle, u.nombre AS usuario, a.usuario_id, a.modulo, a.objeto, a.resultado,
       a.motivo, a.iniciador, v.nombre AS actuando_por, a.actuando_por AS actuando_por_id, a.correlacion, a.entorno,
       a.cambios
     FROM auditoria a LEFT JOIN usuarios u ON u.id = a.usuario_id LEFT JOIN usuarios v ON v.id = a.actuando_por
     WHERE ${where.join(' AND ')} ORDER BY a.id DESC LIMIT ${limite}`,
  )
    .bind(...binds)
    .all<Omit<OpResponse<'getOrganizacionesByIdAuditoria'>[number], 'cambios'> & { cambios: string }>();
  const visibles = await cambiosVisibles(c.env.DB, c.get('user'));
  return reply<'getOrganizacionesByIdAuditoria'>(
    c,
    results.map((r) => ({ ...r, cambios: visibles(r.objeto, r.cambios) })),
  );
});

/**
 * Los cambios de un apunte tal como los puede ver quien mira: sin los valores de los campos restringidos que no
 * puede ver (número de serie, valor de reposición, coste por hora…; ADR 0031).
 */
async function cambiosVisibles(db: D1Database, u: SessionUser) {
  const [activos, personas] = await Promise.all([limites(db, u, 'activos'), limites(db, u, 'personas')]);
  const ocultos: Record<string, ReadonlySet<string>> = {
    activo: new Set(activos.ocultos),
    usuario: new Set(personas.ocultos),
  };
  return (objeto: string, guardado: string) =>
    sinValores(leerCambios(guardado), ocultos[objeto.split(':')[0] ?? ''] ?? new Set());
}

/**
 * El historial de una cosa (`objeto`, como «activo:12») en la organización: cada versión con lo que cambió, quién y
 * cuándo y por qué. Con `a` y `b` (ids de dos versiones), cómo estaba cada campo justo después de cada una. Para
 * quien la administra o tiene `auditoria.ver` en ella; los campos restringidos salen sin valores.
 */
organizaciones.get('/:id/auditoria/historial', async (c) => {
  const org = await auditable(c);
  const objeto = text(c.req.query('objeto'), 'de qué es el historial', 60);
  const { results } = await c.env.DB.prepare(
    `SELECT a.id, a.creado, a.accion, u.nombre AS usuario, a.motivo, a.cambios
     FROM auditoria a LEFT JOIN usuarios u ON u.id = a.usuario_id
     WHERE a.organizacion_id = ? AND a.objeto = ? AND a.cambios <> '' ORDER BY a.id DESC LIMIT 500`,
  )
    .bind(org.id, objeto)
    .all<{ id: number; creado: string; accion: string; usuario: string | null; motivo: string; cambios: string }>();
  const visibles = await cambiosVisibles(c.env.DB, c.get('user'));
  const versiones = results.map((r) => ({ ...r, cambios: visibles(objeto, r.cambios) }));
  const a = optionalId(c.req.query('a'), 'Versión a');
  const b = optionalId(c.req.query('b'), 'Versión b');
  let comparacion = null;
  if (a !== null || b !== null) {
    if (a === null || b === null) fail(400, 'Para comparar, di las dos versiones');
    if (!versiones.some((v) => v.id === a) || !versiones.some((v) => v.id === b))
      fail(404, 'Esa versión no es de este historial');
    const ocultos = new Set(versiones.flatMap((v) => v.cambios.filter((x) => x.oculto).map((x) => x.campo)));
    comparacion = comparar(versiones, a, b).map((x) =>
      ocultos.has(x.campo) ? { ...x, en_a: null, en_b: null, distinto: false, oculto: true } : { ...x, oculto: false },
    );
  }
  return reply<'getOrganizacionesByIdAuditoriaHistorial'>(c, { objeto, versiones, comparacion });
});

type Simulacion = OpResponse<'getOrganizacionesByIdPermisos'>;

/** Explicación de un origen de permiso, para la pantalla. */
function explicar(
  o: OrigenPermiso,
  nombreDe: (id: number) => string,
  personaDe: (id: number) => string,
): Simulacion['permisos'][number]['origenes'][number] {
  switch (o.tipo) {
    case 'rol':
      return {
        tipo: 'rol',
        texto: `Rol «${ROL_NOMBRES[o.rol]}» en su relación con la organización`,
        organizacion_id: null,
        hasta: null,
      };
    case 'rol_propio':
      return {
        tipo: 'rol_propio',
        texto: `Rol propio «${o.nombre}» en su relación con la organización`,
        organizacion_id: null,
        hasta: null,
      };
    case 'propio':
      return {
        tipo: 'propio',
        texto: o.hasta ? `Permiso propio hasta ${o.hasta} UTC` : 'Permiso propio',
        organizacion_id: null,
        hasta: o.hasta,
      };
    case 'alcance':
      return {
        tipo: 'alcance',
        texto: `Alcance de administración en «${nombreDe(o.organizacion_id)}»`,
        organizacion_id: o.organizacion_id,
        hasta: null,
      };
    case 'delegacion':
      return {
        tipo: 'delegacion',
        texto: `Delegado por ${personaDe(o.otorgante_id)} hasta ${o.hasta} UTC`,
        organizacion_id: null,
        hasta: o.hasta,
      };
    case 'emergencia':
      return {
        tipo: 'emergencia',
        texto: `Acceso de emergencia hasta ${o.hasta} UTC`,
        organizacion_id: null,
        hasta: o.hasta,
      };
    case 'soporte':
      return { tipo: 'soporte', texto: 'Acceso de soporte autorizado', organizacion_id: null, hasta: null };
  }
}

const MOTIVOS_DESCARTE = {
  prohibido: 'Se le ha prohibido expresamente (permiso propio no concedido)',
  solo_central: 'Es de ámbito central: solo vale si viene de la organización central',
  entorno_prueba: 'En un entorno de prueba no se cambia nada común a toda la instalación',
} as const;

/**
 * Simulación de permisos: qué puede hacer una persona en esta organización y de dónde sale cada permiso. Usa el mismo
 * cálculo que el servidor en cada petición. Con `permiso`, además, si podría hacer esa acción. Solo para personas de
 * las organizaciones que se administran.
 */
organizaciones.get('/:id/permisos', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const { org, filas } = await administrada(c);
  const id = optionalId(c.req.query('usuario_id'), 'Persona') ?? fail(400, 'Falta la persona');
  const persona = await personaActiva(db, id);
  if (!persona || !(await relacionadaCon(db, persona.id, u.administra))) fail(404, 'Esa persona no existe');
  const r = (await simularPermisos(db, persona, org.id, nowStamp()))!;
  const nombreDe = (x: number) => filas.find((o) => o.id === x)?.nombre ?? String(x);
  const otorgantes = [
    ...new Set(
      Object.values(r.evaluacion.origenes)
        .flat()
        .flatMap((o) => (o?.tipo === 'delegacion' ? [o.otorgante_id] : [])),
    ),
  ];
  const nombres = new Map<number, string>();
  for (const x of otorgantes) {
    const f = await db.prepare('SELECT nombre FROM usuarios WHERE id = ?').bind(x).first<{ nombre: string }>();
    nombres.set(x, f?.nombre ?? `la persona ${x}`);
  }
  const personaDe = (x: number) => nombres.get(x) ?? `la persona ${x}`;
  const pedido = c.req.query('permiso');
  if (pedido !== undefined && !esPermiso(pedido)) fail(400, 'Permiso no válido');
  const out: Simulacion = {
    usuario_id: persona.id,
    organizacion_id: org.id,
    acceso: r.acceso,
    soporte: r.soporte,
    activos_limitados: r.activos?.length ?? null,
    permisos: r.permisos.map((p) => ({
      permiso: p,
      origenes: (r.evaluacion.origenes[p] ?? []).map((o) => explicar(o, nombreDe, personaDe)),
    })),
    descartados: r.evaluacion.descartados.map((d) => ({
      permiso: d.permiso,
      motivo: d.motivo,
      texto: MOTIVOS_DESCARTE[d.motivo],
    })),
    decision: pedido === undefined ? null : r.permisos.includes(pedido as Permiso),
  };
  return reply<'getOrganizacionesByIdPermisos'>(c, out);
});

/** Cambiar la organización en la que se trabaja (si se puede entrar en ella). Se monta en /api/organizacion-activa. */
export const organizacionActiva = new Hono<AppEnv>();
organizacionActiva.put('/', async (c) => {
  const b = await readOpBody<'putOrganizacionActiva'>(c);
  const id = Number(b.organizacion_id);
  if (!c.get('user').organizaciones.some((o) => o.id === id)) fail(404, 'No puedes entrar en esa organización');
  ponerCookieOrganizacion(c, id);
  return reply<'putOrganizacionActiva'>(c, { ok: true });
});
