import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  isoDate,
  nowStamp,
  oneOf,
  optionalDate,
  optionalId,
  optionalInteger,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { sumarMeses } from '../../instrumentos/domain/aptitud.ts';
import { comprobarPersona } from '../../mejora/infra/http.ts';
import { LO_QUE_VALE } from '../../habilitaciones/infra/consultas.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { comprobarProveedor } from '../../proveedores/infra/http.ts';
import {
  type Auditor,
  conflictos,
  faltaParaCerrar,
  faltaParaInforme,
  pendiente,
  type Punto,
  RESULTADOS,
  RIESGOS,
  TIPOS,
} from '../domain/auditoria.ts';

/** Auditorías: qué se revisa, quién, qué se encuentra y en qué acaba. En /api/auditorias-calidad. */
export const auditoriasCalidad = new Hono<AppEnv>();
auditoriasCalidad.use('*', conPermiso('ordenes.ver_todas'));

type Fila = OpResponse<'getAuditoriasCalidad'>[number];
type Ficha = OpResponse<'getAuditoriasCalidadById'>;
type Lista = OpResponse<'getAuditoriasCalidadListas'>[number];
type Pregunta = Lista['preguntas'][number];
type Guardada = Omit<Fila, 'puntos' | 'no_conformidades' | 'otros' | 'pendientes'> &
  Pick<
    Ficha,
    | 'objetivo'
    | 'alcance'
    | 'criterios'
    | 'informe_externo'
    | 'agenda'
    | 'habilitacion'
    | 'habilitacion_nombre'
    | 'conflicto_motivo'
    | 'lista_id'
    | 'lista'
    | 'lista_version'
    | 'anterior_id'
    | 'conclusiones'
    | 'aprobada'
    | 'aprobada_por'
    | 'cerrada'
  >;

const hoy = () => nowStamp().slice(0, 10);
const COLUMNAS = `x.id, x.referencia, x.titulo, x.tipo, x.riesgo, x.fecha, x.hasta, x.estado, x.auditor_id, a.nombre AS auditor,
  x.responsable_id, r.nombre AS responsable, x.proveedor_id, p.nombre AS proveedor, x.entidad, x.repite_meses`;
const DESDE = `calidad_auditorias x LEFT JOIN usuarios a ON a.id = x.auditor_id
  LEFT JOIN usuarios r ON r.id = x.responsable_id LEFT JOIN proveedores p ON p.id = x.proveedor_id`;
const PUNTOS = `SELECT z.id, z.auditoria_id, z.pregunta, z.requisito, z.documento_id, d.codigo AS documento, z.resultado,
    z.evidencia, z.reservado, z.no_conformidad_id, nc.estado AS no_conformidad_estado, z.accion_id,
    ac.estado AS accion_estado, ac.eficacia AS accion_eficacia, u.nombre AS usuario, z.contestado
  FROM calidad_auditoria_puntos z JOIN calidad_auditorias x ON x.id = z.auditoria_id
  LEFT JOIN documentos d ON d.id = z.documento_id LEFT JOIN no_conformidades nc ON nc.id = z.no_conformidad_id
  LEFT JOIN acciones ac ON ac.id = z.accion_id LEFT JOIN usuarios u ON u.id = z.usuario_id`;
type FilaPunto = Punto & Omit<Ficha['puntos'][number], 'pendiente'> & { auditoria_id: number };

auditoriasCalidad.get('/', async (c) => {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const [{ results }, puntos] = await Promise.all([
    db
      .prepare(
        `SELECT ${COLUMNAS} FROM ${DESDE} WHERE x.organizacion_id = ?
         ORDER BY x.estado IN ('cerrada', 'cancelada'), x.fecha, x.id LIMIT 500`,
      )
      .bind(org)
      .all<Omit<Fila, 'puntos' | 'no_conformidades' | 'otros' | 'pendientes'>>(),
    db.prepare(`${PUNTOS} WHERE x.organizacion_id = ? AND z.resultado IS NOT NULL`).bind(org).all<FilaPunto>(),
  ]);
  return reply<'getAuditoriasCalidad'>(
    c,
    results.map((x) => {
      const suyos = puntos.results.filter((p) => p.auditoria_id === x.id);
      return {
        ...x,
        puntos: suyos.length,
        no_conformidades: suyos.filter((p) => p.resultado === 'no_conformidad').length,
        otros: suyos.filter((p) => p.resultado === 'observacion' || p.resultado === 'mejora').length,
        pendientes: suyos.filter(pendiente).length,
      };
    }),
  );
});

// ── Listas de preguntas ──────────────────────────────────────────────────────────────────────────────────────────

auditoriasCalidad.get('/listas', async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT id, nombre, version, preguntas, retirada FROM calidad_listas WHERE organizacion_id = ? ORDER BY retirada, nombre',
  )
    .bind(orgDe(c.get('user')))
    .all<Omit<Lista, 'preguntas' | 'retirada'> & { preguntas: string; retirada: number }>();
  return reply<'getAuditoriasCalidadListas'>(
    c,
    results.map((x) => ({ ...x, preguntas: JSON.parse(x.preguntas) as Pregunta[], retirada: x.retirada === 1 })),
  );
});

async function camposLista(c: Context<AppEnv>) {
  const b = await readOpBody<'postAuditoriasCalidadListas'>(c);
  const nombre = text(b.nombre, 'el nombre', 120);
  if (!Array.isArray(b.preguntas) || !b.preguntas.length) fail(400, 'Apunta al menos una pregunta');
  if (b.preguntas.length > 200) fail(400, 'Como mucho, 200 preguntas');
  const preguntas = b.preguntas.map((p) => ({
    pregunta: text(p.pregunta, 'qué se pregunta', 500),
    requisito: optionalText(p.requisito, 300),
    documento_id: optionalId(p.documento_id, 'Documento'),
  }));
  const docs = [...new Set(preguntas.flatMap((p) => p.documento_id ?? []))];
  const hay = await c.env.DB.prepare(
    'SELECT COUNT(*) AS n FROM documentos WHERE organizacion_id = ? AND id IN (SELECT value FROM json_each(?))',
  )
    .bind(orgDe(c.get('user')), JSON.stringify(docs))
    .first<number>('n');
  if (hay !== docs.length) fail(400, 'Alguno de esos documentos no existe');
  return { nombre, preguntas: JSON.stringify(preguntas), retirada: b.retirada ? 1 : 0 };
}

auditoriasCalidad.post('/listas', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const f = await camposLista(c);
  const { meta } = await c.env.DB.prepare(
    'INSERT INTO calidad_listas (organizacion_id, nombre, preguntas) VALUES (?, ?, ?)',
  )
    .bind(orgDe(c.get('user')), f.nombre, f.preguntas)
    .run();
  return reply<'postAuditoriasCalidadListas'>(c, { id: meta.last_row_id }, 201);
});

/** Las auditorías ya empezadas se quedan con las preguntas que copiaron; las que faltan cogen las nuevas. */
auditoriasCalidad.put('/listas/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const f = await camposLista(c);
  const { meta } = await c.env.DB.prepare(
    `UPDATE calidad_listas SET version = version + (preguntas <> ?2), nombre = ?1, preguntas = ?2, retirada = ?3
     WHERE id = ?4 AND organizacion_id = ?5`,
  )
    .bind(f.nombre, f.preguntas, f.retirada, param(c), orgDe(c.get('user')))
    .run();
  if (!meta.changes) fail(404, 'Esa lista no existe');
  return reply<'putAuditoriasCalidadListasById'>(c, { ok: true });
});

// ── Una auditoría ────────────────────────────────────────────────────────────────────────────────────────────────

const buscar = async (c: Context<AppEnv>): Promise<Guardada> =>
  (await c.env.DB.prepare(
    `SELECT ${COLUMNAS}, x.objetivo, x.alcance, x.criterios, x.informe_externo, x.agenda, x.habilitacion,
       h.nombre AS habilitacion_nombre, x.conflicto_motivo, x.lista_id, l.nombre AS lista, x.lista_version, x.anterior_id, x.conclusiones, x.aprobada,
       q.nombre AS aprobada_por, x.cerrada
     FROM ${DESDE} LEFT JOIN calidad_listas l ON l.id = x.lista_id LEFT JOIN usuarios q ON q.id = x.aprobada_por
     LEFT JOIN tipos_habilitacion h ON h.codigo = x.habilitacion
     WHERE x.id = ? AND x.organizacion_id = ?`,
  )
    .bind(param(c), orgDe(c.get('user')))
    .first<Guardada>()) ?? fail(404, 'Esa auditoría no existe');

/** Quien la dirige y quien le acompaña, con su formación si se pide alguna. */
async function auditores(db: D1Database, x: Guardada): Promise<Auditor[]> {
  const { results } = await db
    .prepare(
      `SELECT u.id, u.nombre, h.usuario_id IS NOT NULL AS tiene, h.caduca FROM usuarios u
       LEFT JOIN ${LO_QUE_VALE} h ON h.usuario_id = u.id AND h.tipo = ?1
       WHERE u.id = ?2 OR u.id IN (SELECT usuario_id FROM calidad_auditoria_equipo WHERE auditoria_id = ?3)
       ORDER BY u.id <> ?2, u.nombre`,
    )
    .bind(x.habilitacion, x.auditor_id, x.id)
    .all<{ id: number; nombre: string; tiene: number; caduca: string | null }>();
  return results.map((a) => ({ id: a.id, nombre: a.nombre, formacion: a.tiene ? { caduca: a.caduca } : null }));
}
const puntosDe = async (db: D1Database, id: number) =>
  (await db.prepare(`${PUNTOS} WHERE z.auditoria_id = ? ORDER BY z.id`).bind(id).all<FilaPunto>()).results;

/** Lo que se necesita para casi todo: la auditoría, su equipo y si quien pregunta puede rellenarla. */
async function contexto(c: Context<AppEnv>) {
  const u = c.get('user');
  const x = await buscar(c);
  const equipo = await auditores(c.env.DB, x);
  const esAuditor = equipo.some((a) => a.id === u.id);
  return { x, equipo, esAuditor, puedeAuditar: esAuditor || tiene(u, 'ordenes.planificar') };
}

auditoriasCalidad.get('/:id', async (c) => {
  const db = c.env.DB;
  const { x, equipo, esAuditor, puedeAuditar } = await contexto(c);
  const [puntos, cambios] = await Promise.all([
    puntosDe(db, x.id),
    db
      .prepare(
        `SELECT z.que, z.detalle, u.nombre AS usuario, z.creado FROM calidad_auditoria_cambios z
         LEFT JOIN usuarios u ON u.id = z.usuario_id WHERE z.auditoria_id = ? ORDER BY z.id DESC LIMIT 100`,
      )
      .bind(x.id)
      .all<Ficha['cambios'][number]>(),
  ]);
  const planifica = tiene(c.get('user'), 'ordenes.planificar');
  return reply<'getAuditoriasCalidadById'>(c, {
    ...x,
    equipo: equipo.filter((a) => a.id !== x.auditor_id).map(({ id, nombre }) => ({ id, nombre })),
    conflictos: conflictos({ ...x, habilitacion: x.habilitacion_nombre, auditores: equipo }),
    puntos: puntos.map((p) => ({
      ...p,
      auditoria_id: undefined,
      // Con quién se habló solo lo lee el equipo que audita.
      reservado: esAuditor ? p.reservado : '',
      pendiente: pendiente(p),
    })),
    cambios: cambios.results,
    falta:
      x.estado === 'en_curso' ? faltaParaInforme(puntos) : x.estado === 'seguimiento' ? faltaParaCerrar(puntos) : [],
    es_auditor: esAuditor,
    puede_auditar: puedeAuditar,
    puede_planificar: planifica,
    puede_aprobar: planifica && !esAuditor,
  });
});

const apuntar = (db: D1Database, id: number | null, que: Ficha['cambios'][number]['que'], detalle: string, u: number) =>
  db
    .prepare(
      `INSERT INTO calidad_auditoria_cambios (auditoria_id, que, detalle, usuario_id)
       VALUES (COALESCE(?, (SELECT MAX(id) FROM calidad_auditorias)), ?, ?, ?)`,
    )
    .bind(id, que, detalle.slice(0, 1000), u);
const ponerEquipo = (db: D1Database, id: number | null, equipo: readonly number[]) =>
  db
    .prepare(
      `INSERT INTO calidad_auditoria_equipo (auditoria_id, usuario_id)
       SELECT COALESCE(?, (SELECT MAX(id) FROM calidad_auditorias)), value FROM json_each(?)`,
    )
    .bind(id, JSON.stringify(equipo));

async function campos(c: Context<AppEnv>) {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'postAuditoriasCalidad'>(c);
  const tipo = oneOf(b.tipo, TIPOS, 'Tipo');
  const f = {
    titulo: text(b.titulo, 'el título', 160),
    tipo,
    objetivo: optionalText(b.objetivo, 1000),
    alcance: text(b.alcance, 'qué se revisa', 1000),
    criterios: text(b.criterios, 'con qué se compara', 1000),
    riesgo: oneOf(b.riesgo ?? 'medio', RIESGOS, 'Riesgo'),
    proveedor_id: tipo === 'proveedor' ? optionalId(b.proveedor_id, 'Proveedor') : null,
    entidad: tipo === 'externa' ? text(b.entidad, 'quién la hace', 160) : '',
    informe_externo: tipo === 'interna' ? '' : optionalText(b.informe_externo, 300),
    fecha: isoDate(b.fecha) ?? fail(400, 'Falta la fecha'),
    hasta: optionalDate(b.hasta, 'Hasta'),
    agenda: optionalText(b.agenda, 2000),
    auditor_id: optionalId(b.auditor_id, 'Quien la dirige'),
    responsable_id: optionalId(b.responsable_id, 'Quien lleva lo que se revisa'),
    habilitacion: optionalText(b.habilitacion, 40) || null,
    lista_id: optionalId(b.lista_id, 'Lista'),
    repite_meses: optionalInteger(b.repite_meses, 'Cada cuántos meses', 1, 60),
  };
  if (tipo === 'proveedor' && f.proveedor_id === null) fail(400, 'Falta a qué proveedor');
  if (f.hasta !== null && f.hasta < f.fecha) fail(400, 'No puede acabar antes de empezar');
  await comprobarProveedor(db, f.proveedor_id);
  if (b.equipo !== undefined && !Array.isArray(b.equipo)) fail(400, 'Equipo no válido');
  const equipo = [...new Set((b.equipo ?? []).map((id) => optionalId(id, 'Equipo') ?? fail(400, 'Equipo no válido')))];
  if (equipo.length > 10) fail(400, 'Como mucho, 10 personas además de quien la dirige');
  for (const id of [f.auditor_id, f.responsable_id, ...equipo]) await comprobarPersona(db, id, org);
  if (
    f.habilitacion !== null &&
    !(await db.prepare('SELECT 1 FROM tipos_habilitacion WHERE codigo = ?').bind(f.habilitacion).first())
  )
    fail(400, 'Esa formación no existe');
  if (
    f.lista_id !== null &&
    !(await db
      .prepare('SELECT 1 FROM calidad_listas WHERE id = ? AND organizacion_id = ?')
      .bind(f.lista_id, org)
      .first())
  )
    fail(400, 'Esa lista no existe');
  return { f, equipo: equipo.filter((id) => id !== f.auditor_id) };
}

const encargada = (titulo: string, fecha: string) => `Te han encargado la auditoría «${titulo}» para el ${fecha}`;

auditoriasCalidad.post('/', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const { f, equipo } = await campos(c);
  const g = { ...f, organizacion_id: orgDe(u), creado_por: u.id };
  const [r] = await db.batch([
    db
      .prepare(
        `INSERT INTO calidad_auditorias (${Object.keys(g).join(', ')}) VALUES (${Object.keys(g)
          .map(() => '?')
          .join(', ')})`,
      )
      .bind(...Object.values(g)),
    ponerEquipo(db, null, equipo),
    apuntar(db, null, 'creada', '', u.id),
  ]);
  const id = r!.meta.last_row_id;
  if (f.auditor_id && f.auditor_id !== u.id)
    await db.batch(
      sentenciasNotificar(db, {
        ...{ para: [f.auditor_id], organizacion: orgDe(u), tipo: 'accion', enlace: `/auditorias/${id}` },
        texto: encargada(f.titulo, f.fecha),
      }),
    );
  await auditar(c, {
    ...{ accion: 'auditorias.crear', modulo: 'mejora', objeto: `auditoria:${id}`, detalle: f.titulo },
  }).run();
  return reply<'postAuditoriasCalidad'>(c, { id }, 201);
});

const NOMBRES: Record<string, string> = {
  ...{
    titulo: 'Título',
    tipo: 'Tipo',
    objetivo: 'Para qué',
    alcance: 'Qué se revisa',
    criterios: 'Con qué se compara',
  },
  ...{ riesgo: 'Riesgo', proveedor_id: 'Proveedor', entidad: 'Quién la hace', informe_externo: 'Informe de fuera' },
  ...{ fecha: 'Fecha', hasta: 'Hasta', agenda: 'Agenda', auditor_id: 'Quién la dirige', lista_id: 'Lista' },
  ...{ responsable_id: 'Quién lleva lo que se revisa', habilitacion: 'Formación', repite_meses: 'Cada cuánto' },
};

/** Se prepara mientras no ha empezado. Después, lo que se revisa y quién lo revisa ya no cambia. */
auditoriasCalidad.put('/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const { x, equipo: antes } = await contexto(c);
  if (x.estado !== 'planificada') fail(409, 'Ya ha empezado: no se puede cambiar cómo se preparó');
  const { f, equipo } = await campos(c);
  const cambia = Object.entries(f).filter(([k, v]) => x[k as keyof Guardada] !== v);
  const otros = antes.map((a) => a.id).filter((id) => id !== x.auditor_id);
  const otroEquipo = equipo.length !== otros.length || equipo.some((id) => !otros.includes(id));
  const nombres = [...cambia.map(([k]) => NOMBRES[k]), ...(otroEquipo ? ['Equipo'] : [])].join(', ');
  if (!nombres) return reply<'putAuditoriasCalidadById'>(c, { ok: true });
  await db.batch([
    exigir(db, `(SELECT estado FROM calidad_auditorias WHERE id = ?) = 'planificada'`, x.id),
    db
      .prepare(
        `UPDATE calidad_auditorias SET ${Object.keys(f)
          .map((k) => `${k} = ?`)
          .join(', ')} WHERE id = ?`,
      )
      .bind(...Object.values(f), x.id),
    db.prepare('DELETE FROM calidad_auditoria_equipo WHERE auditoria_id = ?').bind(x.id),
    ponerEquipo(db, x.id, equipo),
    apuntar(db, x.id, 'cambiada', nombres, u.id),
    ...(f.auditor_id && f.auditor_id !== u.id && (f.auditor_id !== x.auditor_id || f.fecha !== x.fecha)
      ? sentenciasNotificar(db, {
          ...{ para: [f.auditor_id], organizacion: orgDe(u), tipo: 'accion', enlace: `/auditorias/${x.id}` },
          texto: encargada(f.titulo, f.fecha),
        })
      : []),
  ]);
  return reply<'putAuditoriasCalidadById'>(c, { ok: true });
});

/** Un punto que no estaba en la lista: lo que se encuentra al mirar. */
auditoriasCalidad.post('/:id/puntos', async (c) => {
  const db = c.env.DB;
  const { x, puedeAuditar } = await contexto(c);
  if (!puedeAuditar) fail(403, 'Solo puede el equipo que audita');
  if (x.estado !== 'en_curso') fail(409, 'Solo se apunta mientras se está haciendo');
  const b = await readOpBody<'postAuditoriasCalidadByIdPuntos'>(c);
  const [, r] = await db.batch([
    exigir(db, `(SELECT estado FROM calidad_auditorias WHERE id = ?) = 'en_curso'`, x.id),
    db
      .prepare('INSERT INTO calidad_auditoria_puntos (auditoria_id, pregunta, requisito) VALUES (?, ?, ?)')
      .bind(x.id, text(b.pregunta, 'qué se ha mirado', 500), optionalText(b.requisito, 300)),
  ]);
  return reply<'postAuditoriasCalidadByIdPuntos'>(c, { id: r!.meta.last_row_id }, 201);
});

async function punto(c: Context<AppEnv>, id: number): Promise<FilaPunto> {
  return (
    (await c.env.DB.prepare(`${PUNTOS} WHERE z.id = ? AND z.auditoria_id = ?`)
      .bind(param(c, 'punto'), id)
      .first<FilaPunto>()) ?? fail(404, 'Ese punto no existe')
  );
}

auditoriasCalidad.put('/:id/puntos/:punto', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const { x, esAuditor, puedeAuditar } = await contexto(c);
  if (!puedeAuditar) fail(403, 'Solo puede el equipo que audita');
  if (x.estado !== 'en_curso') fail(409, 'Solo se apunta mientras se está haciendo');
  const p = await punto(c, x.id);
  const b = await readOpBody<'putAuditoriasCalidadByIdPuntosByPunto'>(c);
  const resultado = b.resultado ? oneOf(b.resultado, RESULTADOS, 'Resultado') : null;
  if (resultado !== p.resultado && (p.no_conformidad_id !== null || p.accion_id !== null))
    fail(409, 'De este punto ya ha salido algo que hacer: no se puede cambiar el resultado');
  const evidencia = optionalText(b.evidencia, 2000);
  if (resultado && resultado !== 'no_aplica' && !evidencia) fail(400, 'Apunta qué se vio');
  await db.batch([
    exigir(
      db,
      `(SELECT estado FROM calidad_auditorias WHERE id = ?) = 'en_curso' AND EXISTS (SELECT 1 FROM calidad_auditoria_puntos
         WHERE id = ? AND no_conformidad_id IS ? AND accion_id IS ?)`,
      ...[x.id, p.id, p.no_conformidad_id, p.accion_id],
    ),
    db
      .prepare(
        `UPDATE calidad_auditoria_puntos SET resultado = ?, evidencia = ?, reservado = ?, usuario_id = ?, contestado = ?
         WHERE id = ?`,
      )
      .bind(
        ...[resultado, evidencia],
        // Quien no es del equipo no ve las notas reservadas, así que tampoco las pisa.
        ...[esAuditor ? optionalText(b.reservado, 2000) : p.reservado, u.id, resultado ? nowStamp() : null, p.id],
      ),
  ]);
  return reply<'putAuditoriasCalidadByIdPuntosByPunto'>(c, { ok: true });
});

/** Lo que se encuentra pasa a no conformidad; una observación o una idea de mejora, a acción. */
auditoriasCalidad.post('/:id/puntos/:punto/derivar', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const { x, puedeAuditar } = await contexto(c);
  if (!puedeAuditar) fail(403, 'Solo puede el equipo que audita');
  if (x.estado !== 'en_curso' && x.estado !== 'informe' && x.estado !== 'seguimiento')
    fail(409, 'Esta auditoría ya no admite cambios');
  const p = await punto(c, x.id);
  if (p.no_conformidad_id !== null || p.accion_id !== null) fail(409, 'De este punto ya ha salido algo que hacer');
  const esNc = p.resultado === 'no_conformidad';
  if (!esNc && p.resultado !== 'observacion' && p.resultado !== 'mejora')
    fail(400, 'Primero di que es una no conformidad, una observación o una mejora');
  const b = await readOpBody<'postAuditoriasCalidadByIdPuntosByPuntoDerivar'>(c);
  const titulo = text(b.titulo, 'el título', 160);
  const responsable_id = optionalId(b.responsable_id, 'Responsable');
  await comprobarPersona(db, responsable_id, org);
  const fecha = optionalDate(b.fecha, 'Antes del');
  const de = `Auditoría ${x.referencia}: ${x.titulo}`;
  const campo = esNc ? 'no_conformidad_id' : 'accion_id';
  const tabla = esNc ? 'no_conformidades' : 'acciones';
  const res = await db.batch([
    exigir(
      db,
      'EXISTS (SELECT 1 FROM calidad_auditoria_puntos WHERE id = ? AND no_conformidad_id IS NULL AND accion_id IS NULL)',
      p.id,
    ),
    esNc
      ? db
          .prepare(
            `INSERT INTO no_conformidades (organizacion_id, titulo, origen, detectada, descripcion, requisito, evidencia,
               proveedor_id, responsable_id, fecha_objetivo, creado_por) VALUES (?, ?, 'auditoria', ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .bind(
            ...[org, titulo, hoy(), `${p.pregunta}\n${p.evidencia}`.slice(0, 2000), p.requisito || x.criterios, de],
            ...[x.proveedor_id, responsable_id, fecha, u.id],
          )
      : db
          .prepare(
            `INSERT INTO acciones (organizacion_id, titulo, descripcion, responsable_id, fecha_limite)
             VALUES (?, ?, ?, ?, ?)`,
          )
          .bind(org, titulo, `${de}\n${p.evidencia}`.slice(0, 2000), responsable_id, fecha),
    db.prepare(`UPDATE calidad_auditoria_puntos SET ${campo} = (SELECT MAX(id) FROM ${tabla}) WHERE id = ?`).bind(p.id),
    ...(esNc
      ? [
          db
            .prepare(
              `INSERT INTO no_conformidad_cambios (no_conformidad_id, que, detalle, usuario_id)
               VALUES ((SELECT MAX(id) FROM no_conformidades), 'creada', ?, ?)`,
            )
            .bind(de, u.id),
        ]
      : []),
  ]);
  const id = res[1]!.meta.last_row_id;
  await db.batch(
    sentenciasNotificar(db, {
      ...{ para: responsable_id ? [responsable_id] : 'ordenes.planificar', organizacion: org, salvo: u.id },
      ...{ tipo: 'accion', enlace: esNc ? `/no-conformidades/${id}` : '/mejora?pestana=acciones' },
      texto: `De la auditoría «${x.titulo}» sale ${esNc ? 'una no conformidad' : 'una acción'}: ${titulo}`,
    }),
  );
  return reply<'postAuditoriasCalidadByIdPuntosByPuntoDerivar'>(c, { id }, 201);
});

/** Los pasos: empezar, mandar el informe, devolverlo o aprobarlo, cerrarla o cancelarla. */
auditoriasCalidad.post('/:id/estado', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const { x, equipo, esAuditor, puedeAuditar } = await contexto(c);
  if (!puedeAuditar) fail(403, 'Solo puede el equipo que audita o quien planifica');
  const b = await readOpBody<'postAuditoriasCalidadByIdEstado'>(c);
  const a = oneOf(b.estado, ['en_curso', 'informe', 'seguimiento', 'cerrada', 'cancelada'] as const, 'Estado');
  const planifica = tiene(u, 'ordenes.planificar');
  const enlace = `/auditorias/${x.id}`;
  const aviso = { organizacion: orgDe(u), salvo: u.id, tipo: 'accion' as const, enlace };
  const cambios: Record<string, string | number | null> = { estado: a };
  const extra: D1PreparedStatement[] = [];
  let que: Ficha['cambios'][number]['que'];
  let detalle = optionalText(b.texto, 1000);
  if (a === 'en_curso' && x.estado === 'planificada') {
    if (x.tipo !== 'externa' && !x.auditor_id) fail(409, 'Antes de empezar, di quién la dirige');
    const malos = conflictos({ ...x, habilitacion: x.habilitacion_nombre, auditores: equipo });
    // Se puede seguir, porque en un taller pequeño no siempre hay otra persona, pero queda escrito por qué.
    if (malos.length) detalle = text(b.texto, `por qué se hace así: ${malos.join('; ')}`, 1000);
    que = 'empezada';
    cambios.conflicto_motivo = malos.length ? detalle : '';
    if (x.lista_id !== null) {
      cambios.lista_version =
        (await db
          .prepare('SELECT version FROM calidad_listas WHERE id = ?')
          .bind(x.lista_id)
          .first<number>('version')) ?? null;
      extra.push(
        exigir(db, '(SELECT version FROM calidad_listas WHERE id = ?) = ?', x.lista_id, cambios.lista_version),
        db
          .prepare(
            `INSERT INTO calidad_auditoria_puntos (auditoria_id, pregunta, requisito, documento_id)
             SELECT ?, value ->> 'pregunta', value ->> 'requisito', value ->> 'documento_id'
             FROM json_each((SELECT preguntas FROM calidad_listas WHERE id = ?)) ORDER BY key`,
          )
          .bind(x.id, x.lista_id),
      );
    }
  } else if (a === 'informe' && x.estado === 'en_curso') {
    const falta = faltaParaInforme(await puntosDe(db, x.id));
    if (falta.length) fail(409, `Para mandar el informe falta ${falta.join(', ')}`);
    cambios.conclusiones = text(b.texto, 'las conclusiones', 4000);
    [que, detalle] = ['informe', ''];
    extra.push(
      ...sentenciasNotificar(db, {
        ...aviso,
        ...{ para: 'ordenes.planificar', texto: `El informe de la auditoría «${x.titulo}» espera tu visto bueno` },
      }),
    );
  } else if (a === 'en_curso' && x.estado === 'informe') {
    requirePermiso(c, 'ordenes.planificar');
    [que, detalle] = ['devuelta', text(b.texto, 'qué hay que revisar', 1000)];
    if (x.auditor_id)
      extra.push(
        ...sentenciasNotificar(db, {
          ...aviso,
          ...{ para: [x.auditor_id], texto: `Te devuelven el informe de «${x.titulo}»: ${detalle}`.slice(0, 300) },
        }),
      );
  } else if (a === 'seguimiento' && x.estado === 'informe') {
    if (!planifica || esAuditor) fail(403, 'El visto bueno lo da alguien que planifique y no haya auditado');
    que = 'aprobada';
    Object.assign(cambios, { aprobada: nowStamp(), aprobada_por: u.id });
    const para = [...new Set([x.responsable_id, x.auditor_id])].filter((id) => id !== null);
    extra.push(
      ...sentenciasNotificar(db, { ...aviso, para, texto: `Aprobado el informe de la auditoría «${x.titulo}»` }),
    );
    if (x.repite_meses) {
      const fecha = sumarMeses(x.fecha, x.repite_meses);
      detalle = [detalle, `La siguiente queda para el ${fecha.split('-').reverse().join('/')}`]
        .filter(Boolean)
        .join('. ');
      extra.push(
        db
          .prepare(
            `INSERT INTO calidad_auditorias (organizacion_id, titulo, tipo, objetivo, alcance, criterios, riesgo,
               proveedor_id, entidad, fecha, agenda, auditor_id, responsable_id, habilitacion, lista_id, repite_meses,
               anterior_id, creado_por)
             SELECT organizacion_id, titulo, tipo, objetivo, alcance, criterios, riesgo, proveedor_id, entidad, ?, agenda,
               auditor_id, responsable_id, habilitacion, lista_id, repite_meses, id, ? FROM calidad_auditorias WHERE id = ?`,
          )
          .bind(fecha, u.id, x.id),
        ponerEquipo(
          db,
          null,
          equipo.map((e) => e.id).filter((id) => id !== x.auditor_id),
        ),
        apuntar(db, null, 'creada', `Es la siguiente de la número ${x.referencia}`, u.id),
      );
    }
  } else if (a === 'cerrada' && x.estado === 'seguimiento') {
    requirePermiso(c, 'ordenes.planificar');
    const falta = faltaParaCerrar(await puntosDe(db, x.id));
    if (falta.length) fail(409, `Para cerrarla falta ${falta.join(', ')}`);
    que = 'cerrada';
    cambios.cerrada = nowStamp();
  } else if (a === 'cancelada' && (x.estado === 'planificada' || x.estado === 'en_curso')) {
    requirePermiso(c, 'ordenes.planificar');
    [que, detalle] = ['cancelada', text(b.texto, 'por qué no se hace', 1000)];
  } else return fail(409, 'No puede pasar a ese estado');
  await db.batch([
    exigir(db, '(SELECT estado FROM calidad_auditorias WHERE id = ?) = ?', x.id, x.estado),
    db
      .prepare(
        `UPDATE calidad_auditorias SET ${Object.keys(cambios)
          .map((k) => `${k} = ?`)
          .join(', ')} WHERE id = ?`,
      )
      .bind(...Object.values(cambios), x.id),
    apuntar(db, x.id, que, detalle, u.id),
    ...extra,
  ]);
  await auditar(c, {
    ...{ accion: 'auditorias.estado', modulo: 'mejora', objeto: `auditoria:${x.id}`, detalle: que, motivo: detalle },
  }).run();
  return reply<'postAuditoriasCalidadByIdEstado'>(c, { ok: true });
});
