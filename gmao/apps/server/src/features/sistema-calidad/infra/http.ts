import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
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
import { COLUMNAS_ACCION, comprobarPersona, DESDE_ACCION } from '../../mejora/infra/http.ts';
import { ajustesDe } from '../../organizaciones/infra/ajustes.ts';
import { nivelDe } from '../domain/riesgo.ts';
import { objetivosCalidad } from './objetivos.ts';
import { revisionesDireccion } from './revisiones.ts';

/** Qué abarca el sistema de calidad, sus procesos, lo que hay que cumplir y los riesgos. En /api/sistema-calidad. */
export const sistemaCalidad = new Hono<AppEnv>();
sistemaCalidad.use('*', conPermiso('ordenes.ver_todas'));

sistemaCalidad.route('/objetivos', objetivosCalidad);
sistemaCalidad.route('/revisiones', revisionesDireccion);

const TIPOS = ['direccion', 'principal', 'apoyo'] as const;
const ORIGENES = ['cliente', 'fabricante', 'organizacion', 'norma'] as const;
type Mapa = OpResponse<'getSistemaCalidad'>;

const hoy = () => nowStamp().slice(0, 10);
const puede = (c: Context<AppEnv>) => tiene(c.get('user'), 'ordenes.planificar');

sistemaCalidad.get('/', async (c) => {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const [alcances, procesos, enlaces, documentos] = await Promise.all([
    db
      .prepare(
        `SELECT x.id, x.alcance, x.centros, x.exclusiones, x.desde, u.nombre AS usuario FROM sgc_alcances x
         LEFT JOIN usuarios u ON u.id = x.creado_por WHERE x.organizacion_id = ? ORDER BY x.desde DESC, x.id DESC LIMIT 50`,
      )
      .bind(org)
      .all<Mapa['alcances'][number]>(),
    db
      .prepare(
        `SELECT x.id, x.nombre, x.tipo, x.para_que, x.entradas, x.salidas, x.recursos, x.habilitacion,
           h.nombre AS habilitacion_nombre, x.responsable_id, u.nombre AS responsable, x.retirado,
           (SELECT COUNT(*) FROM sgc_requisitos r WHERE r.proceso_id = x.id AND r.aplica = 1
             AND (r.hasta IS NULL OR r.hasta >= ?2)) AS requisitos,
           (SELECT COUNT(*) FROM sgc_riesgos r WHERE r.proceso_id = x.id AND r.cerrado IS NULL) AS riesgos
         FROM sgc_procesos x LEFT JOIN tipos_habilitacion h ON h.codigo = x.habilitacion
         LEFT JOIN usuarios u ON u.id = x.responsable_id WHERE x.organizacion_id = ?1 ORDER BY x.nombre LIMIT 200`,
      )
      .bind(org, hoy())
      .all<Omit<Mapa['procesos'][number], 'da_a' | 'documentos' | 'retirado'> & { retirado: number }>(),
    db
      .prepare(
        `SELECT e.de_id, e.a_id, e.que FROM sgc_proceso_enlaces e JOIN sgc_procesos p ON p.id = e.de_id
         WHERE p.organizacion_id = ? ORDER BY e.de_id, e.a_id LIMIT 4000`,
      )
      .bind(org)
      .all<{ de_id: number; a_id: number; que: string }>(),
    db
      .prepare(
        `SELECT e.proceso_id, d.id, d.codigo || ' · ' || d.titulo AS nombre FROM sgc_proceso_documentos e
         JOIN sgc_procesos p ON p.id = e.proceso_id JOIN documentos d ON d.id = e.documento_id
         WHERE p.organizacion_id = ? ORDER BY d.codigo LIMIT 4000`,
      )
      .bind(org)
      .all<{ proceso_id: number; id: number; nombre: string }>(),
  ]);
  return reply<'getSistemaCalidad'>(c, {
    hoy: hoy(),
    alcances: alcances.results,
    procesos: procesos.results.map((p) => ({
      ...{ ...p, retirado: p.retirado === 1 },
      da_a: enlaces.results.filter((e) => e.de_id === p.id).map((e) => ({ proceso_id: e.a_id, que: e.que })),
      documentos: documentos.results.filter((d) => d.proceso_id === p.id).map((d) => ({ id: d.id, nombre: d.nombre })),
    })),
    puede: puede(c),
  });
});

/** Cambiar lo que abarca es apuntarlo otra vez: lo de antes se queda, con sus fechas. */
sistemaCalidad.post('/alcance', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const b = await readOpBody<'postSistemaCalidadAlcance'>(c);
  const alcance = text(b.alcance, 'qué abarca', 2000);
  const desde = optionalDate(b.desde, 'Desde cuándo') ?? hoy();
  const db = c.env.DB;
  const u = c.get('user');
  const { meta } = await db
    .prepare(
      `INSERT INTO sgc_alcances (alcance, centros, exclusiones, desde, organizacion_id, creado_por)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(alcance, optionalText(b.centros, 1000), optionalText(b.exclusiones, 2000), desde, orgDe(u), u.id)
    .run();
  await auditar(c, {
    ...{ accion: 'sistema_calidad.alcance', modulo: 'mejora', objeto: `sgc_alcance:${meta.last_row_id}` },
    detalle: `Desde el ${desde}`,
  }).run();
  return reply<'postSistemaCalidadAlcance'>(c, { id: meta.last_row_id }, 201);
});

// ── Procesos ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** Que todos esos ids estén en la organización. */
async function comprobar(c: Context<AppEnv>, tabla: 'sgc_procesos' | 'documentos', ids: number[], error: string) {
  if (!ids.length) return;
  const n = await c.env.DB.prepare(
    `SELECT COUNT(*) AS n FROM ${tabla} WHERE organizacion_id = ? AND id IN (SELECT value FROM json_each(?))`,
  )
    .bind(orgDe(c.get('user')), JSON.stringify(ids))
    .first<number>('n');
  if (n !== ids.length) fail(400, error);
}
const proceso = async (c: Context<AppEnv>, id = param(c)) =>
  (await c.env.DB.prepare('SELECT id, nombre, responsable_id FROM sgc_procesos WHERE id = ? AND organizacion_id = ?')
    .bind(id, orgDe(c.get('user')))
    .first<{ id: number; nombre: string; responsable_id: number | null }>()) ?? fail(404, 'Ese proceso no existe');

async function camposProceso(c: Context<AppEnv>, id: number | null, responsable: number | null) {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'postSistemaCalidadProcesos'>(c);
  const nombre = text(b.nombre, 'el nombre', 120);
  if (
    await db
      .prepare('SELECT 1 FROM sgc_procesos WHERE organizacion_id = ? AND nombre = ? AND id IS NOT ?')
      .bind(org, nombre, id)
      .first()
  )
    fail(409, 'Ya hay un proceso con ese nombre');
  const responsable_id = optionalId(b.responsable_id, 'Responsable');
  if (responsable_id !== responsable) await comprobarPersona(db, responsable_id, org);
  const habilitacion = optionalText(b.habilitacion, 40) || null;
  if (
    habilitacion !== null &&
    !(await db.prepare('SELECT 1 FROM tipos_habilitacion WHERE codigo = ?').bind(habilitacion).first())
  )
    fail(400, 'Esa formación no existe');
  const enlaces = (Array.isArray(b.da_a) ? b.da_a : []).map((e) => ({
    a: optionalId(e?.proceso_id, 'Proceso') ?? fail(400, 'Falta a qué proceso'),
    que: text(e?.que, 'qué le da al otro proceso', 200),
  }));
  const documentos = (Array.isArray(b.documentos) ? b.documentos : []).map(
    (d) => optionalId(d, 'Documento') ?? fail(400, 'Documento no válido'),
  );
  if (enlaces.length > 30 || documentos.length > 50) fail(400, 'Son demasiados');
  const destinos = enlaces.map((e) => e.a);
  if (new Set(destinos).size !== destinos.length) fail(400, 'Un proceso está dos veces: ponlo todo en la misma línea');
  if (id !== null && destinos.includes(id)) fail(400, 'Un proceso no se da cosas a sí mismo');
  if (new Set(documentos).size !== documentos.length) fail(400, 'Un documento está dos veces');
  await comprobar(c, 'sgc_procesos', destinos, 'Alguno de los procesos no existe');
  await comprobar(c, 'documentos', documentos, 'Alguno de los documentos no existe');
  return {
    fila: {
      ...{ nombre, tipo: oneOf(b.tipo, TIPOS, 'De qué tipo es'), para_que: optionalText(b.para_que, 500) },
      ...{ entradas: optionalText(b.entradas, 1000), salidas: optionalText(b.salidas, 1000) },
      ...{ recursos: optionalText(b.recursos, 1000), habilitacion, responsable_id },
      retirado: b.retirado === true ? 1 : 0,
    },
    ...{ enlaces, documentos },
  };
}
type Campos = Awaited<ReturnType<typeof camposProceso>>;
const relaciones = (db: D1Database, id: number, f: Campos) => [
  db.prepare('DELETE FROM sgc_proceso_enlaces WHERE de_id = ?').bind(id),
  db.prepare('DELETE FROM sgc_proceso_documentos WHERE proceso_id = ?').bind(id),
  db
    .prepare(
      `INSERT INTO sgc_proceso_enlaces (de_id, a_id, que)
       SELECT ?, value ->> 'a', value ->> 'que' FROM json_each(?)`,
    )
    .bind(id, JSON.stringify(f.enlaces)),
  db
    .prepare('INSERT INTO sgc_proceso_documentos (proceso_id, documento_id) SELECT ?, value FROM json_each(?)')
    .bind(id, JSON.stringify(f.documentos)),
];

sistemaCalidad.post('/procesos', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const f = await camposProceso(c, null, null);
  const cuantos = await db
    .prepare('SELECT COUNT(*) AS n FROM sgc_procesos WHERE organizacion_id = ?')
    .bind(orgDe(u))
    .first<number>('n');
  if (cuantos! >= 200) fail(400, 'Como mucho, 200 procesos');
  const { meta } = await db
    .prepare(
      `INSERT INTO sgc_procesos (nombre, tipo, para_que, entradas, salidas, recursos, habilitacion, responsable_id,
         retirado, organizacion_id, creado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(...Object.values(f.fila), orgDe(u), u.id)
    .run();
  await db.batch(relaciones(db, meta.last_row_id, f));
  return reply<'postSistemaCalidadProcesos'>(c, { id: meta.last_row_id }, 201);
});

sistemaCalidad.put('/procesos/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const x = await proceso(c);
  const f = await camposProceso(c, x.id, x.responsable_id);
  await db.batch([
    db
      .prepare(
        `UPDATE sgc_procesos SET nombre = ?, tipo = ?, para_que = ?, entradas = ?, salidas = ?, recursos = ?,
           habilitacion = ?, responsable_id = ?, retirado = ? WHERE id = ?`,
      )
      .bind(...Object.values(f.fila), x.id),
    ...relaciones(db, x.id, f),
    auditar(c, {
      ...{ accion: 'sistema_calidad.proceso', modulo: 'mejora', objeto: `sgc_proceso:${x.id}` },
      detalle: f.fila.nombre,
    }),
  ]);
  return reply<'putSistemaCalidadProcesosById'>(c, { ok: true });
});

// ── Requisitos ───────────────────────────────────────────────────────────────────────────────────────────────────

sistemaCalidad.get('/requisitos', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT x.id, x.que, x.origen, x.fuente, x.edicion, x.desde, x.hasta, x.aplica, x.como, x.proceso_id,
       p.nombre AS proceso, x.responsable_id, u.nombre AS responsable, x.revisar
     FROM sgc_requisitos x LEFT JOIN sgc_procesos p ON p.id = x.proceso_id LEFT JOIN usuarios u ON u.id = x.responsable_id
     WHERE x.organizacion_id = ? ORDER BY x.fuente, x.id LIMIT 1000`,
  )
    .bind(orgDe(c.get('user')))
    .all<Omit<OpResponse<'getSistemaCalidadRequisitos'>[number], 'aplica'> & { aplica: number }>();
  return reply<'getSistemaCalidadRequisitos'>(
    c,
    results.map((x) => ({ ...x, aplica: x.aplica === 1 })),
  );
});

async function camposRequisito(c: Context<AppEnv>, responsable: number | null) {
  const b = await readOpBody<'postSistemaCalidadRequisitos'>(c);
  const desde = optionalDate(b.desde, 'Desde cuándo');
  const hasta = optionalDate(b.hasta, 'Hasta cuándo');
  if (desde && hasta && hasta < desde) fail(400, 'No puede acabar antes de empezar');
  const proceso_id = optionalId(b.proceso_id, 'Proceso');
  if (proceso_id !== null) await comprobar(c, 'sgc_procesos', [proceso_id], 'Ese proceso no existe');
  const responsable_id = optionalId(b.responsable_id, 'Responsable');
  if (responsable_id !== responsable) await comprobarPersona(c.env.DB, responsable_id, orgDe(c.get('user')));
  const aplica = b.aplica !== false;
  return {
    ...{ que: text(b.que, 'qué se pide', 1000), origen: oneOf(b.origen, ORIGENES, 'Quién lo pide') },
    ...{ fuente: text(b.fuente, 'de dónde sale', 200), edicion: optionalText(b.edicion, 60), desde, hasta },
    ...{ aplica: aplica ? 1 : 0, como: aplica ? optionalText(b.como, 1000) : text(b.como, 'por qué no aplica', 1000) },
    ...{ proceso_id, responsable_id, revisar: aplica ? optionalDate(b.revisar, 'Cuándo se repasa') : null },
  };
}

sistemaCalidad.post('/requisitos', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const u = c.get('user');
  const f = await camposRequisito(c, null);
  const { meta } = await c.env.DB.prepare(
    `INSERT INTO sgc_requisitos (que, origen, fuente, edicion, desde, hasta, aplica, como, proceso_id, responsable_id,
       revisar, organizacion_id, creado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(...Object.values(f), orgDe(u), u.id)
    .run();
  return reply<'postSistemaCalidadRequisitos'>(c, { id: meta.last_row_id }, 201);
});

sistemaCalidad.put('/requisitos/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const x =
    (await db
      .prepare('SELECT id, responsable_id FROM sgc_requisitos WHERE id = ? AND organizacion_id = ?')
      .bind(param(c), orgDe(c.get('user')))
      .first<{ id: number; responsable_id: number | null }>()) ?? fail(404, 'Ese requisito no existe');
  const f = await camposRequisito(c, x.responsable_id);
  await db.batch([
    db
      .prepare(
        `UPDATE sgc_requisitos SET que = ?, origen = ?, fuente = ?, edicion = ?, desde = ?, hasta = ?, aplica = ?, como = ?,
           proceso_id = ?, responsable_id = ?, revisar = ? WHERE id = ?`,
      )
      .bind(...Object.values(f), x.id),
    auditar(c, {
      ...{ accion: 'sistema_calidad.requisito', modulo: 'mejora', objeto: `sgc_requisito:${x.id}` },
      detalle: f.fuente,
    }),
  ]);
  return reply<'putSistemaCalidadRequisitosById'>(c, { ok: true });
});

// ── Riesgos y oportunidades ──────────────────────────────────────────────────────────────────────────────────────

type Riesgo = OpResponse<'getSistemaCalidadRiesgos'>[number];
const VIVAS = `(SELECT COUNT(*) FROM acciones a WHERE a.sgc_riesgo_id = x.id AND a.estado <> 'descartada')`;
const COLUMNAS = `x.id, x.tipo, x.titulo, x.proceso_id, p.nombre AS proceso, x.responsable_id, u.nombre AS responsable,
  x.revisar, x.cerrado, v.probabilidad, v.impacto, v.nivel, ${VIVAS} AS acciones`;
const DESDE = `sgc_riesgos x LEFT JOIN sgc_procesos p ON p.id = x.proceso_id
  LEFT JOIN usuarios u ON u.id = x.responsable_id
  JOIN sgc_riesgo_valoraciones v ON v.id = (SELECT MAX(z.id) FROM sgc_riesgo_valoraciones z WHERE z.riesgo_id = x.id)`;

sistemaCalidad.get('/riesgos', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT ${COLUMNAS} FROM ${DESDE} WHERE x.organizacion_id = ?
     ORDER BY x.cerrado IS NOT NULL, v.probabilidad * v.impacto DESC, x.id DESC LIMIT 1000`,
  )
    .bind(orgDe(c.get('user')))
    .all<Riesgo>();
  return reply<'getSistemaCalidadRiesgos'>(c, results);
});

type Ficha = OpResponse<'getSistemaCalidadRiesgosById'>;
type Guardado = Omit<Ficha, 'valoraciones' | 'lista_acciones' | 'puede'>;
const riesgo = async (c: Context<AppEnv>) =>
  (await c.env.DB.prepare(
    `SELECT ${COLUMNAS}, x.descripcion, x.cerrado_motivo, q.nombre AS cerrado_por FROM ${DESDE}
     LEFT JOIN usuarios q ON q.id = x.cerrado_por WHERE x.id = ? AND x.organizacion_id = ?`,
  )
    .bind(param(c), orgDe(c.get('user')))
    .first<Guardado>()) ?? fail(404, 'Eso no existe');

sistemaCalidad.get('/riesgos/:id', async (c) => {
  const db = c.env.DB;
  const x = await riesgo(c);
  const [valoraciones, acciones] = await Promise.all([
    db
      .prepare(
        `SELECT v.probabilidad, v.impacto, v.nivel, v.motivo, u.nombre AS usuario, v.creado
         FROM sgc_riesgo_valoraciones v LEFT JOIN usuarios u ON u.id = v.usuario_id
         WHERE v.riesgo_id = ? ORDER BY v.id DESC LIMIT 200`,
      )
      .bind(x.id)
      .all<Ficha['valoraciones'][number]>(),
    db
      .prepare(`SELECT ${COLUMNAS_ACCION} ${DESDE_ACCION} WHERE x.sgc_riesgo_id = ? ORDER BY x.id LIMIT 200`)
      .bind(x.id)
      .all<Ficha['lista_acciones'][number]>(),
  ]);
  return reply<'getSistemaCalidadRiesgosById'>(c, {
    ...{ ...x, valoraciones: valoraciones.results, lista_acciones: acciones.results, puede: puede(c) },
  });
});

async function valorar(c: Context<AppEnv>, b: { probabilidad?: unknown; impacto?: unknown }) {
  const probabilidad = optionalInteger(b.probabilidad, 'Probabilidad', 1, 5) ?? fail(400, 'Di cómo de probable es');
  const impacto = optionalInteger(b.impacto, 'Impacto', 1, 5) ?? fail(400, 'Di cuánto importaría');
  const a = await ajustesDe(c.env.DB, orgDe(c.get('user')));
  const limites = { medio: Number(a.riesgo_calidad_medio), alto: Number(a.riesgo_calidad_alto) };
  return { probabilidad, impacto, nivel: nivelDe(probabilidad, impacto, limites) };
}
async function camposRiesgo(c: Context<AppEnv>, b: Record<string, unknown>, responsable: number | null) {
  const proceso_id = optionalId(b.proceso_id, 'Proceso');
  if (proceso_id !== null) await comprobar(c, 'sgc_procesos', [proceso_id], 'Ese proceso no existe');
  const responsable_id = optionalId(b.responsable_id, 'Responsable');
  if (responsable_id !== responsable) await comprobarPersona(c.env.DB, responsable_id, orgDe(c.get('user')));
  return {
    ...{ tipo: oneOf(b.tipo, ['riesgo', 'oportunidad'] as const, 'Qué es'), titulo: text(b.titulo, 'el título', 160) },
    ...{ descripcion: optionalText(b.descripcion, 2000), proceso_id, responsable_id },
    revisar: optionalDate(b.revisar, 'Cuándo se repasa'),
  };
}

sistemaCalidad.post('/riesgos', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postSistemaCalidadRiesgos'>(c);
  const f = await camposRiesgo(c, b, null);
  const v = await valorar(c, b);
  const [r] = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO sgc_riesgos (tipo, titulo, descripcion, proceso_id, responsable_id, revisar, organizacion_id,
           creado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(...Object.values(f), orgDe(u), u.id),
    db
      .prepare(
        `INSERT INTO sgc_riesgo_valoraciones (riesgo_id, probabilidad, impacto, nivel, usuario_id)
         VALUES (last_insert_rowid(), ?, ?, ?, ?)`,
      )
      .bind(v.probabilidad, v.impacto, v.nivel, u.id),
  ]);
  return reply<'postSistemaCalidadRiesgos'>(c, { id: r!.results[0]!.id }, 201);
});

const abierto = async (c: Context<AppEnv>) => {
  requirePermiso(c, 'ordenes.planificar');
  const x = await riesgo(c);
  if (x.cerrado) fail(409, 'Ya está cerrado');
  return x;
};

sistemaCalidad.put('/riesgos/:id', async (c) => {
  const x = await abierto(c);
  const f = await camposRiesgo(c, await readOpBody<'putSistemaCalidadRiesgosById'>(c), x.responsable_id);
  await c.env.DB.prepare(
    `UPDATE sgc_riesgos SET tipo = ?, titulo = ?, descripcion = ?, proceso_id = ?, responsable_id = ?, revisar = ?
     WHERE id = ?`,
  )
    .bind(...Object.values(f), x.id)
    .run();
  return reply<'putSistemaCalidadRiesgosById'>(c, { ok: true });
});

/** Valorarlo otra vez: queda al lado de las de antes, con por qué ha cambiado. */
sistemaCalidad.post('/riesgos/:id/valorar', async (c) => {
  const x = await abierto(c);
  const db = c.env.DB;
  const b = await readOpBody<'postSistemaCalidadRiesgosByIdValorar'>(c);
  const v = await valorar(c, b);
  const motivo = text(b.motivo, 'en qué te basas', 500);
  const revisar = optionalDate(b.revisar, 'Cuándo se repasa');
  await db.batch([
    exigir(db, '(SELECT cerrado FROM sgc_riesgos WHERE id = ?) IS NULL', x.id),
    db
      .prepare(
        `INSERT INTO sgc_riesgo_valoraciones (riesgo_id, probabilidad, impacto, nivel, motivo, usuario_id)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .bind(x.id, v.probabilidad, v.impacto, v.nivel, motivo, c.get('user').id),
    db.prepare('UPDATE sgc_riesgos SET revisar = ? WHERE id = ?').bind(revisar, x.id),
  ]);
  return reply<'postSistemaCalidadRiesgosByIdValorar'>(c, { ok: true });
});

/** Cerrarlo, porque ya no puede pasar o se ha aprovechado, o volver a abrirlo. Siempre con el porqué. */
sistemaCalidad.post('/riesgos/:id/estado', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const x = await riesgo(c);
  const b = await readOpBody<'postSistemaCalidadRiesgosByIdEstado'>(c);
  const accion = oneOf(b.accion, ['cerrar', 'reabrir'] as const, 'Qué se hace');
  if ((accion === 'cerrar') !== (x.cerrado === null))
    fail(409, 'Alguien lo ha cambiado mientras tanto: vuelve a abrirlo');
  const motivo = text(b.motivo, 'por qué', 500);
  if (accion === 'cerrar') {
    const vivas = await db
      .prepare(`SELECT COUNT(*) AS n FROM acciones WHERE sgc_riesgo_id = ? AND estado IN ('pendiente', 'en_curso')`)
      .bind(x.id)
      .first<number>('n');
    if (vivas) fail(409, vivas === 1 ? 'Queda una acción sin terminar' : `Quedan ${vivas} acciones sin terminar`);
  }
  await db.batch([
    exigir(db, '(SELECT cerrado FROM sgc_riesgos WHERE id = ?) IS ?', x.id, x.cerrado),
    db
      .prepare('UPDATE sgc_riesgos SET cerrado = ?, cerrado_motivo = ?, cerrado_por = ? WHERE id = ?')
      .bind(...(accion === 'cerrar' ? [nowStamp(), motivo, c.get('user').id] : [null, '', null]), x.id),
    auditar(c, {
      ...{ accion: 'sistema_calidad.riesgo', modulo: 'mejora', objeto: `sgc_riesgo:${x.id}` },
      ...{ detalle: `${accion}: ${x.titulo}`, motivo },
    }),
  ]);
  return reply<'postSistemaCalidadRiesgosByIdEstado'>(c, { ok: true });
});
