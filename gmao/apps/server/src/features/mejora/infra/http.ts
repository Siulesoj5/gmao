import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { conPermiso, filtroActivos, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalDate, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { notificar } from '../../notificaciones/infra/notificar.ts';
import {
  EFICACIAS,
  ESTADOS_ACCION,
  ESTADOS_ANALISIS,
  ishikawaGuardado,
  leerIshikawa,
  leerPorques,
  METODOS,
} from '../domain/analisis.ts';

type Accion = OpResponse<'getAcciones'>[number];

/**
 * Mejora: análisis de causa raíz de las averías que se repiten y las acciones que salen de ellos (o sueltas), con su
 * responsable, fecha límite y si han sido eficaces. Se monta en /api (rutas /analisis y /acciones).
 */
export const mejora = new Hono<AppEnv>();
mejora.use('/analisis/*', conPermiso('ordenes.ver_todas'));
mejora.use('/analisis', conPermiso('ordenes.ver_todas'));
mejora.use('/acciones/*', conPermiso('ordenes.ver_todas'));
mejora.use('/acciones', conPermiso('ordenes.ver_todas'));

const COLUMNAS_ANALISIS = `n.id, n.titulo, n.activo_id, a.codigo AS activo_codigo, a.nombre AS activo_nombre, n.elemento_id,
  CASE WHEN e.id IS NULL THEN NULL ELSE su.nombre || ' › ' || e.nombre END AS elemento, n.metodo, n.problema,
  n.causa_raiz, n.estado, n.responsable_id, r.nombre AS responsable, n.creado, n.cerrado,
  (SELECT COUNT(*) FROM acciones x WHERE x.analisis_id = n.id) AS acciones,
  (SELECT COUNT(*) FROM acciones x WHERE x.analisis_id = n.id AND x.estado IN ('pendiente', 'en_curso')) AS acciones_abiertas`;
const DESDE_ANALISIS = `FROM analisis n LEFT JOIN activos a ON a.id = n.activo_id
  LEFT JOIN tax_elementos e ON e.id = n.elemento_id LEFT JOIN tax_subunidades su ON su.id = e.subunidad_id
  LEFT JOIN usuarios r ON r.id = n.responsable_id`;

export const COLUMNAS_ACCION = `x.id, x.analisis_id, n.titulo AS analisis, x.titulo, x.descripcion, x.responsable_id,
  u.nombre AS responsable, x.fecha_limite, x.estado, x.eficacia, x.creado, x.hecha, x.no_conformidad_id,
  nc.titulo AS no_conformidad, x.proyecto_id, pm.titulo AS proyecto, x.amfe_fila_id, af.amfe_id, am.titulo AS amfe, x.sgc_riesgo_id, sr.titulo AS sgc_riesgo, x.sgc_revision_id, sv.titulo AS sgc_revision, x.autoevaluacion_id,
  ev.titulo AS autoevaluacion, x.externalizacion_id, pe.nombre AS externalizacion, x.criterio, x.fecha_original, x.prorroga_motivo`;
export const DESDE_ACCION = `FROM acciones x LEFT JOIN analisis n ON n.id = x.analisis_id LEFT JOIN usuarios u ON u.id = x.responsable_id
  LEFT JOIN no_conformidades nc ON nc.id = x.no_conformidad_id LEFT JOIN proyectos_mejora pm ON pm.id = x.proyecto_id
  LEFT JOIN amfe_filas af ON af.id = x.amfe_fila_id LEFT JOIN amfes am ON am.id = af.amfe_id
  LEFT JOIN sgc_riesgos sr ON sr.id = x.sgc_riesgo_id
  LEFT JOIN sgc_revisiones sv ON sv.id = x.sgc_revision_id LEFT JOIN autoevaluaciones ev ON ev.id = x.autoevaluacion_id
  LEFT JOIN externalizacion_revisiones xr ON xr.id = x.externalizacion_id LEFT JOIN proveedores pe ON pe.id = xr.proveedor_id`;

mejora.get('/analisis', async (c) => {
  const estado = c.req.query('estado') || null;
  const { results } = await c.env.DB.prepare(
    `SELECT ${COLUMNAS_ANALISIS} ${DESDE_ANALISIS} WHERE n.organizacion_id = ? AND (? IS NULL OR n.estado = ?)
     ORDER BY n.estado = 'abierto' DESC, n.creado DESC`,
  )
    .bind(orgDe(c.get('user')), estado, estado)
    .all<OpResponse<'getAnalisis'>[number]>();
  return reply<'getAnalisis'>(c, results);
});

/**
 * Averías que piden un análisis: el mismo elemento de la misma máquina con 3 averías o más en los últimos 180 días y
 * sin un análisis abierto.
 */
mejora.get('/analisis/candidatos', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT o.activo_id, a.codigo AS activo_codigo, a.nombre AS activo_nombre, o.elemento_id,
       su.nombre || ' › ' || e.nombre AS elemento, COUNT(*) AS averias, MAX(o.creada) AS ultima,
       group_concat(o.id) AS ordenes
     FROM ordenes o JOIN activos a ON a.id = o.activo_id JOIN tax_elementos e ON e.id = o.elemento_id
     JOIN tax_subunidades su ON su.id = e.subunidad_id
     WHERE o.tipo = 'correctiva' AND o.sigue_a IS NULL AND o.parte_de IS NULL AND o.estado != 'cancelada' AND o.creada >= datetime('now', '-180 days')
       AND ${filtroActivos(c.get('user'))}
       AND NOT EXISTS (SELECT 1 FROM analisis n WHERE n.activo_id = o.activo_id AND n.elemento_id = o.elemento_id
                       AND n.estado = 'abierto')
     GROUP BY o.activo_id, o.elemento_id HAVING COUNT(*) >= 3 ORDER BY averias DESC, ultima DESC LIMIT 20`,
  ).all<Omit<OpResponse<'getAnalisisCandidatos'>[number], 'ordenes'> & { ordenes: string }>();
  return reply<'getAnalisisCandidatos'>(
    c,
    results.map((r) => ({ ...r, ordenes: r.ordenes.split(',').map(Number) })),
  );
});

async function buscarAnalisis(db: D1Database, id: number, org: number) {
  return (
    (await db
      .prepare(
        `SELECT ${COLUMNAS_ANALISIS}, n.porques, n.ishikawa ${DESDE_ANALISIS} WHERE n.id = ? AND n.organizacion_id = ?`,
      )
      .bind(id, org)
      .first<
        Omit<OpResponse<'getAnalisisById'>, 'porques' | 'ishikawa' | 'ordenes' | 'lista_acciones'> & {
          porques: string;
          ishikawa: string;
        }
      >()) ?? fail(404, 'Ese análisis no existe')
  );
}

mejora.get('/analisis/:id', async (c) => {
  const db = c.env.DB;
  const n = await buscarAnalisis(db, param(c), orgDe(c.get('user')));
  const [ordenes, acciones] = await Promise.all([
    db
      .prepare(
        `SELECT o.id, o.titulo, o.estado, o.creada, o.horas_parada FROM analisis_ordenes ao
         JOIN ordenes o ON o.id = ao.orden_id WHERE ao.analisis_id = ? ORDER BY o.creada DESC`,
      )
      .bind(n.id)
      .all<OpResponse<'getAnalisisById'>['ordenes'][number]>(),
    db
      .prepare(`SELECT ${COLUMNAS_ACCION} ${DESDE_ACCION} WHERE x.analisis_id = ? ORDER BY x.id`)
      .bind(n.id)
      .all<Accion>(),
  ]);
  return reply<'getAnalisisById'>(c, {
    ...n,
    porques: n.porques ? n.porques.split('\n') : [],
    ishikawa: ishikawaGuardado(n.ishikawa),
    ordenes: ordenes.results,
    lista_acciones: acciones.results,
  });
});

export async function comprobarPersona(db: D1Database, id: number | null, org: number): Promise<void> {
  if (
    id !== null &&
    !(await db
      .prepare(
        `SELECT 1 FROM usuarios u JOIN relaciones r ON r.usuario_id = u.id
         WHERE u.id = ? AND u.activo = 1 AND r.organizacion_id = ? AND r.estado = 'activa'
           AND (r.hasta IS NULL OR r.hasta > datetime('now'))`,
      )
      .bind(id, org)
      .first())
  ) {
    fail(400, 'Esa persona no existe o está dada de baja');
  }
}

async function camposAnalisis(db: D1Database, b: Record<string, unknown>, u: SessionUser) {
  const activo_id = optionalId(b.activo_id, 'Máquina');
  const elemento_id = optionalId(b.elemento_id, 'Elemento');
  if (
    activo_id !== null &&
    !(await db
      .prepare(`SELECT 1 FROM activos a WHERE a.id = ? AND ${filtroActivos(u)}`)
      .bind(activo_id)
      .first())
  ) {
    fail(400, 'Esa máquina no existe');
  }
  if (
    elemento_id !== null &&
    !(await db.prepare('SELECT 1 FROM tax_elementos WHERE id = ?').bind(elemento_id).first())
  ) {
    fail(400, 'Ese elemento no existe');
  }
  const responsable_id = optionalId(b.responsable_id, 'Responsable');
  await comprobarPersona(db, responsable_id, orgDe(u));
  const ordenes = Array.isArray(b.ordenes) ? [...new Set(b.ordenes.map(Number))] : [];
  if (ordenes.length > 50 || ordenes.some((n) => !Number.isInteger(n) || n <= 0)) fail(400, 'Órdenes no válidas');
  if (ordenes.length) {
    const { results } = await db
      .prepare(
        `SELECT o.id FROM ordenes o JOIN activos a ON a.id = o.activo_id
         WHERE o.id IN (${ordenes.map(() => '?').join(', ')}) AND ${filtroActivos(u)}`,
      )
      .bind(...ordenes)
      .all();
    if (results.length !== ordenes.length) fail(400, 'Alguna orden no existe');
  }
  return {
    titulo: text(b.titulo, 'el título', 160),
    activo_id,
    elemento_id,
    metodo: oneOf(b.metodo ?? '5porques', METODOS, 'Método'),
    problema: optionalText(b.problema, 2000),
    porques: leerPorques(b.porques).join('\n'),
    ishikawa: JSON.stringify(leerIshikawa(b.ishikawa)),
    causa_raiz: optionalText(b.causa_raiz, 2000),
    responsable_id,
    ordenes,
  };
}

const sentenciasOrdenes = (db: D1Database, id: number, ordenes: number[]) => [
  db.prepare('DELETE FROM analisis_ordenes WHERE analisis_id = ?').bind(id),
  ...ordenes.map((o) => db.prepare('INSERT INTO analisis_ordenes (analisis_id, orden_id) VALUES (?, ?)').bind(id, o)),
];

mejora.post('/analisis', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const f = await camposAnalisis(db, await readOpBody<'postAnalisis'>(c), c.get('user'));
  const fila = await db
    .prepare(
      `INSERT INTO analisis (titulo, activo_id, elemento_id, metodo, problema, porques, ishikawa, causa_raiz,
         responsable_id, creado_por, organizacion_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(
      f.titulo,
      f.activo_id,
      f.elemento_id,
      f.metodo,
      f.problema,
      f.porques,
      f.ishikawa,
      f.causa_raiz,
      f.responsable_id,
      c.get('user').id,
      orgDe(c.get('user')),
    )
    .first<{ id: number }>();
  await db.batch(sentenciasOrdenes(db, fila!.id, f.ordenes));
  return reply<'postAnalisis'>(c, { id: fila!.id }, 201);
});

mejora.put('/analisis/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const n = await buscarAnalisis(db, param(c), orgDe(c.get('user')));
  const b = await readOpBody<'putAnalisisById'>(c);
  const f = await camposAnalisis(db, b, c.get('user'));
  const estado = oneOf(b.estado ?? n.estado, ESTADOS_ANALISIS, 'Estado');
  if (estado === 'cerrado' && !f.causa_raiz) fail(400, 'Para cerrar el análisis escribe la causa raíz');
  const cerrado = estado === 'cerrado' ? (n.cerrado ?? nowStamp()) : null;
  await db.batch([
    db
      .prepare(
        `UPDATE analisis SET titulo = ?, activo_id = ?, elemento_id = ?, metodo = ?, problema = ?, porques = ?,
           ishikawa = ?, causa_raiz = ?, responsable_id = ?, estado = ?, cerrado = ? WHERE id = ?`,
      )
      .bind(
        f.titulo,
        f.activo_id,
        f.elemento_id,
        f.metodo,
        f.problema,
        f.porques,
        f.ishikawa,
        f.causa_raiz,
        f.responsable_id,
        estado,
        cerrado,
        n.id,
      ),
    ...sentenciasOrdenes(db, n.id, f.ordenes),
  ]);
  return reply<'putAnalisisById'>(c, { ok: true });
});

/** Las acciones de mejora. `mias=1`: solo las de quien pregunta; `abiertas=1`: pendientes o en curso. */
mejora.get('/acciones', async (c) => {
  const mias = c.req.query('mias') === '1' ? c.get('user').id : null;
  const abiertas = c.req.query('abiertas') === '1' ? 1 : null;
  const { results } = await c.env.DB.prepare(
    `SELECT ${COLUMNAS_ACCION} ${DESDE_ACCION}
     WHERE x.organizacion_id = ? AND (? IS NULL OR x.responsable_id = ?)
       AND (? IS NULL OR x.estado IN ('pendiente', 'en_curso'))
     ORDER BY x.estado IN ('pendiente', 'en_curso') DESC, x.fecha_limite IS NULL, x.fecha_limite, x.id DESC`,
  )
    .bind(orgDe(c.get('user')), mias, mias, abiertas)
    .all<Accion>();
  return reply<'getAcciones'>(c, results);
});

mejora.post('/acciones', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const b = await readOpBody<'postAcciones'>(c);
  const analisis_id = optionalId(b.analisis_id, 'Análisis');
  if (analisis_id !== null) await buscarAnalisis(db, analisis_id, orgDe(c.get('user')));
  const no_conformidad_id = optionalId(b.no_conformidad_id, 'No conformidad');
  if (
    no_conformidad_id !== null &&
    !(await db
      .prepare(`SELECT 1 FROM no_conformidades WHERE id = ? AND organizacion_id = ? AND estado = 'abierta'`)
      .bind(no_conformidad_id, orgDe(c.get('user')))
      .first())
  )
    fail(400, 'Esa no conformidad no existe o ya está cerrada');
  const proyecto_id = optionalId(b.proyecto_id, 'Proyecto');
  if (
    proyecto_id !== null &&
    !(await db
      .prepare(`SELECT 1 FROM proyectos_mejora WHERE id = ? AND organizacion_id = ? AND estado = 'abierto'`)
      .bind(proyecto_id, orgDe(c.get('user')))
      .first())
  )
    fail(400, 'Ese proyecto no existe o ya está terminado');
  const autoevaluacion_id = optionalId(b.autoevaluacion_id, 'Autoevaluación');
  if (
    autoevaluacion_id !== null &&
    !(await db
      .prepare(`SELECT 1 FROM autoevaluaciones WHERE id = ? AND organizacion_id = ? AND estado <> 'descartada'`)
      .bind(autoevaluacion_id, orgDe(c.get('user')))
      .first())
  )
    fail(400, 'Esa autoevaluación no existe');
  const amfe_fila_id = optionalId(b.amfe_fila_id, 'Fallo');
  const amfe_id =
    amfe_fila_id === null
      ? null
      : ((await db
          .prepare(
            `SELECT x.id FROM amfe_filas f JOIN amfes x ON x.id = f.amfe_id
             WHERE f.id = ? AND f.retirada = 0 AND x.retirado = 0 AND x.organizacion_id = ?`,
          )
          .bind(amfe_fila_id, orgDe(c.get('user')))
          .first<number>('id')) ?? fail(400, 'Ese fallo no existe'));
  const sgc_riesgo_id = optionalId(b.sgc_riesgo_id, 'Riesgo');
  if (
    sgc_riesgo_id !== null &&
    !(await db
      .prepare('SELECT 1 FROM sgc_riesgos WHERE id = ? AND organizacion_id = ? AND cerrado IS NULL')
      .bind(sgc_riesgo_id, orgDe(c.get('user')))
      .first())
  )
    fail(400, 'Ese riesgo no existe o ya está cerrado');
  const sgc_revision_id = optionalId(b.sgc_revision_id, 'Revisión');
  if (
    sgc_revision_id !== null &&
    !(await db
      .prepare(`SELECT 1 FROM sgc_revisiones WHERE id = ? AND organizacion_id = ? AND estado <> 'descartada'`)
      .bind(sgc_revision_id, orgDe(c.get('user')))
      .first())
  )
    fail(400, 'Esa revisión no existe');
  const externalizacion_id = optionalId(b.externalizacion_id, 'Revisión');
  if (
    externalizacion_id !== null &&
    !(await db
      .prepare(
        `SELECT 1 FROM externalizacion_revisiones WHERE id = ? AND organizacion_id = ? AND estado <> 'descartada'`,
      )
      .bind(externalizacion_id, orgDe(c.get('user')))
      .first())
  )
    fail(400, 'Esa revisión no existe');
  // En una no conformidad, cómo se sabrá si ha funcionado se escribe antes de hacerla, no después.
  const criterio =
    no_conformidad_id === null ? optionalText(b.criterio, 500) : text(b.criterio, 'cómo se sabrá si funciona', 500);
  const responsable_id = optionalId(b.responsable_id, 'Responsable');
  await comprobarPersona(db, responsable_id, orgDe(c.get('user')));
  const titulo = text(b.titulo, 'qué hay que hacer', 200);
  const fecha_limite = optionalDate(b.fecha_limite, 'Fecha límite');
  const fila = await db
    .prepare(
      `INSERT INTO acciones (analisis_id, titulo, descripcion, responsable_id, fecha_limite, organizacion_id,
         no_conformidad_id, criterio, proyecto_id, amfe_fila_id, autoevaluacion_id, sgc_riesgo_id, sgc_revision_id,
         externalizacion_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(
      analisis_id,
      titulo,
      optionalText(b.descripcion, 2000),
      responsable_id,
      fecha_limite,
      orgDe(c.get('user')),
      no_conformidad_id,
      criterio,
      proyecto_id,
      amfe_fila_id,
      autoevaluacion_id,
      sgc_riesgo_id,
      sgc_revision_id,
      externalizacion_id,
    )
    .first<{ id: number }>();
  if (responsable_id !== null && responsable_id !== c.get('user').id) {
    await notificar(db, {
      para: [responsable_id],
      tipo: 'accion',
      texto: `Te han encargado una acción de mejora: «${titulo}»${fecha_limite ? ` antes del ${fecha_limite}` : ''}`,
      enlace: no_conformidad_id
        ? `/no-conformidades/${no_conformidad_id}`
        : proyecto_id
          ? `/proyectos/${proyecto_id}`
          : amfe_id
            ? `/amfe/${amfe_id}`
            : autoevaluacion_id
              ? `/autoevaluacion/${autoevaluacion_id}`
              : sgc_riesgo_id
                ? `/sistema-calidad/riesgos/${sgc_riesgo_id}`
                : sgc_revision_id
                  ? `/sistema-calidad/revisiones/${sgc_revision_id}`
                  : externalizacion_id
                    ? `/proveedores/revisiones/${externalizacion_id}`
                    : '/mejora',
    });
  }
  return reply<'postAcciones'>(c, { id: fila!.id }, 201);
});

/**
 * Cambiar una acción. Quien planifica cambia todo; la persona responsable solo su estado y su eficacia (por ejemplo,
 * marcarla como hecha).
 */
mejora.put('/acciones/:id', async (c) => {
  const db = c.env.DB;
  const user = c.get('user');
  const x =
    (await db
      .prepare(`SELECT ${COLUMNAS_ACCION} ${DESDE_ACCION} WHERE x.id = ? AND x.organizacion_id = ?`)
      .bind(param(c), orgDe(user))
      .first<Accion>()) ?? fail(404, 'Esa acción no existe');
  if (
    x.no_conformidad_id !== null &&
    !(await db
      .prepare(`SELECT 1 FROM no_conformidades WHERE id = ? AND estado = 'abierta'`)
      .bind(x.no_conformidad_id)
      .first())
  )
    fail(409, 'Su no conformidad ya está cerrada: si hace falta, vuelve a abrirla');
  if (
    x.proyecto_id !== null &&
    !(await db
      .prepare(`SELECT 1 FROM proyectos_mejora WHERE id = ? AND estado = 'abierto'`)
      .bind(x.proyecto_id)
      .first())
  )
    fail(409, 'Su proyecto ya está terminado');
  // En lo que cuelga de otra cosa (una no conformidad, un proyecto…), el plazo y quién dice si ha funcionado no son cosa de quien la hace.
  const seguida =
    x.no_conformidad_id !== null ||
    x.proyecto_id !== null ||
    x.amfe_fila_id !== null ||
    x.autoevaluacion_id !== null ||
    x.sgc_riesgo_id !== null ||
    x.sgc_revision_id !== null;
  const planifica = tiene(user, 'ordenes.planificar');
  if (!planifica && x.responsable_id !== user.id) fail(403, 'Solo puede cambiarla quien la tiene encargada');
  const b = await readOpBody<'putAccionesById'>(c);
  const estado = oneOf(b.estado ?? x.estado, ESTADOS_ACCION, 'Estado');
  const eficacia = oneOf(b.eficacia ?? x.eficacia, EFICACIAS, 'Eficacia');
  if (eficacia && estado !== 'hecha') fail(400, 'La eficacia se valora cuando la acción está hecha');
  if (eficacia !== x.eficacia && seguida && (!planifica || x.responsable_id === user.id))
    fail(403, 'Si ha funcionado lo dice otra persona que planifique, no quien la ha hecho');
  const hecha = estado === 'hecha' ? (x.hecha ?? nowStamp()) : null;
  let titulo = x.titulo;
  let descripcion = x.descripcion;
  let responsable_id = x.responsable_id;
  let fecha_limite = x.fecha_limite;
  let fecha_original = x.fecha_original;
  let prorroga_motivo = x.prorroga_motivo;
  if (planifica) {
    if (b.titulo !== undefined) titulo = text(b.titulo, 'qué hay que hacer', 200);
    if (b.descripcion !== undefined) descripcion = optionalText(b.descripcion, 2000);
    if (b.responsable_id !== undefined) {
      responsable_id = optionalId(b.responsable_id, 'Responsable');
      await comprobarPersona(db, responsable_id, orgDe(user));
      // Si no, bastaría con ponerla a nombre de otro para valorar uno mismo lo que ha hecho.
      if (seguida && x.estado === 'hecha' && responsable_id !== x.responsable_id)
        fail(409, 'Ya está hecha: no se le puede cambiar el responsable');
    }
    if (b.fecha_limite !== undefined) fecha_limite = optionalDate(b.fecha_limite, 'Fecha límite');
    // Alargar el plazo pide el motivo, y la primera fecha no se pierde.
    if (seguida && x.fecha_limite && (!fecha_limite || fecha_limite > x.fecha_limite)) {
      prorroga_motivo = text(b.prorroga_motivo, 'por qué se alarga el plazo', 300);
      fecha_original ??= x.fecha_limite;
    }
  }
  // Si no era de nadie, queda a nombre de quien la da por hecha, para que la valore otra persona.
  if (seguida && hecha) responsable_id ??= user.id;
  await db
    .prepare(
      `UPDATE acciones SET titulo = ?, descripcion = ?, responsable_id = ?, fecha_limite = ?, estado = ?, eficacia = ?,
         hecha = ?, fecha_original = ?, prorroga_motivo = ? WHERE id = ?`,
    )
    .bind(
      titulo,
      descripcion,
      responsable_id,
      fecha_limite,
      estado,
      eficacia,
      hecha,
      fecha_original,
      prorroga_motivo,
      x.id,
    )
    .run();
  return reply<'putAccionesById'>(c, { ok: true });
});
