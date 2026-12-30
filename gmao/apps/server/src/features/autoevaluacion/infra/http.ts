import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroOrg, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalDate, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { COLUMNAS_ACCION, comprobarPersona, DESDE_ACCION } from '../../mejora/infra/http.ts';
import {
  type Criterio,
  DE_ENTRADA,
  leerModelo,
  leerPuntos,
  maximo,
  type Modelo,
  nota,
  preguntas,
  total,
} from '../domain/autoevaluacion.ts';

/** Autoevaluación de la organización y lo que reconocen los de fuera. En /api/autoevaluaciones. */
export const autoevaluaciones = new Hono<AppEnv>();
autoevaluaciones.use('*', conPermiso('ordenes.ver_todas'));

type Ficha = OpResponse<'getAutoevaluacionesById'>;
type Estado = Ficha['estado'];
interface Guardada {
  id: number;
  titulo: string;
  alcance: string;
  modelo_id: number | null;
  modelo_nombre: string | null;
  modelo_numero: number | null;
  modelo: string | null;
  fecha_limite: string | null;
  responsable_id: number | null;
  responsable: string | null;
  estado: Estado;
  cerrada: string | null;
  cerrada_por: string | null;
}
interface Nota {
  autoevaluacion_id: number;
  criterio: string;
  consenso: number;
  usuario_id: number | null;
  usuario: string | null;
  puntos: string;
  evidencias: string;
  fuertes: string;
  mejorar: string;
}

const COLUMNAS = `x.id, x.titulo, x.alcance, x.modelo_id, m.nombre AS modelo_nombre, m.numero AS modelo_numero, m.modelo,
  x.fecha_limite, x.responsable_id, r.nombre AS responsable, x.estado, x.cerrada, q.nombre AS cerrada_por`;
const DESDE = `autoevaluaciones x LEFT JOIN excelencia_modelos m ON m.id = x.modelo_id
  LEFT JOIN usuarios r ON r.id = x.responsable_id LEFT JOIN usuarios q ON q.id = x.cerrada_por`;
const COLUMNAS_NOTA = `n.autoevaluacion_id, n.criterio, n.consenso, n.usuario_id, u.nombre AS usuario, n.puntos,
  n.evidencias, n.fuertes, n.mejorar`;
const NOMBRE = 'El del programa';

const modeloDe = (x: { modelo: string | null }): Modelo => (x.modelo ? (JSON.parse(x.modelo) as Modelo) : DE_ENTRADA);
const puntosDe = (n: { puntos: string }) => JSON.parse(n.puntos) as number[];
const acordadas = (ns: readonly Nota[]) =>
  new Map(ns.filter((n) => n.consenso).map((n) => [n.criterio, puntosDe(n)] as const));

autoevaluaciones.get('/', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const [xs, ns] = await Promise.all([
    db
      .prepare(
        `SELECT ${COLUMNAS} FROM ${DESDE} WHERE ${filtroOrg(u, 'x')} AND x.estado <> 'descartada'
         ORDER BY x.id DESC LIMIT 200`,
      )
      .all<Guardada>(),
    db
      .prepare(
        `SELECT ${COLUMNAS_NOTA} FROM autoevaluacion_notas n JOIN autoevaluaciones x ON x.id = n.autoevaluacion_id
         LEFT JOIN usuarios u ON u.id = n.usuario_id
         WHERE ${filtroOrg(u, 'x')} AND x.estado <> 'descartada' AND (n.consenso = 1 OR n.usuario_id = ?) LIMIT 5000`,
      )
      .bind(u.id)
      .all<Nota>(),
  ]);
  return reply<'getAutoevaluaciones'>(
    c,
    xs.results.map((x) => {
      const m = modeloDe(x);
      const suyas = ns.results.filter((n) => n.autoevaluacion_id === x.id);
      return {
        ...{ id: x.id, titulo: x.titulo, modelo: x.modelo_nombre ?? NOMBRE, estado: x.estado, cerrada: x.cerrada },
        ...{ responsable: x.responsable, fecha_limite: x.fecha_limite, criterios: m.criterios.length },
        // Mientras cada uno va por su lado, lo que lleva uno mismo; después, lo acordado.
        hechos: suyas.filter((n) => n.consenso === (x.estado === 'abierta' ? 0 : 1)).length,
        ...{ puntos: x.estado === 'cerrada' ? total(m, acordadas(suyas)) : null, maximo: maximo(m) },
      };
    }),
  );
});

// ── Con qué se mira ──────────────────────────────────────────────────────────────────────────────────────────────

/** La última versión de cada modelo, y el que trae el programa. */
autoevaluaciones.get('/modelos', async (c) => {
  const u = c.get('user');
  const { results } = await c.env.DB.prepare(
    `SELECT m.id, m.nombre, m.numero, m.modelo FROM excelencia_modelos m WHERE m.organizacion_id = ?
       AND NOT EXISTS (SELECT 1 FROM excelencia_modelos z
         WHERE z.organizacion_id = m.organizacion_id AND z.nombre = m.nombre AND z.numero > m.numero)
     ORDER BY m.nombre LIMIT 50`,
  )
    .bind(orgDe(u))
    .all<{ id: number; nombre: string; numero: number; modelo: string }>();
  return reply<'getAutoevaluacionesModelos'>(c, {
    modelos: [
      { id: null, nombre: NOMBRE, numero: 0, ...DE_ENTRADA },
      ...results.map((m) => ({ id: m.id, nombre: m.nombre, numero: m.numero, ...(JSON.parse(m.modelo) as Modelo) })),
    ],
    puede: tiene(u, 'catalogos.gestionar'),
  });
});

/** Con un nombre nuevo, otro modelo; con uno que ya está, otra versión. Lo ya hecho sigue con la suya. */
autoevaluaciones.post('/modelos', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postAutoevaluacionesModelos'>(c);
  const nombre = text(b.nombre, 'el nombre', 80);
  if (nombre === NOMBRE) fail(400, 'Ese nombre es el del modelo que trae el programa: ponle otro');
  const modelo = leerModelo(b);
  const antes = await db
    .prepare('SELECT MAX(numero) AS n FROM excelencia_modelos WHERE organizacion_id = ? AND nombre = ?')
    .bind(orgDe(u), nombre)
    .first<number | null>('n');
  const cuantos = await db
    .prepare('SELECT COUNT(DISTINCT nombre) AS n FROM excelencia_modelos WHERE organizacion_id = ?')
    .bind(orgDe(u))
    .first<number>('n');
  if (!antes && cuantos! >= 50) fail(400, 'Como mucho, 50 modelos');
  const numero = (antes ?? 0) + 1;
  const { meta } = await db
    .prepare(
      'INSERT INTO excelencia_modelos (organizacion_id, nombre, numero, modelo, creado_por) VALUES (?, ?, ?, ?, ?)',
    )
    .bind(orgDe(u), nombre, numero, JSON.stringify(modelo), u.id)
    .run();
  await auditar(c, {
    ...{ accion: 'autoevaluacion.modelo', modulo: 'mejora', objeto: `excelencia_modelo:${meta.last_row_id}` },
    detalle: `${nombre}, versión ${numero}`,
  }).run();
  return reply<'postAutoevaluacionesModelos'>(c, { id: meta.last_row_id }, 201);
});

// ── Lo que dicen los de fuera ────────────────────────────────────────────────────────────────────────────────────

autoevaluaciones.get('/reconocimientos', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT x.id, x.tipo, x.titulo, x.entidad, x.fecha, x.valido_hasta, x.alcance, x.resultado, x.documento_id,
       d.codigo || ' · ' || d.titulo AS documento
     FROM reconocimientos x LEFT JOIN documentos d ON d.id = x.documento_id
     WHERE ${filtroOrg(c.get('user'), 'x')} ORDER BY x.fecha DESC, x.id DESC LIMIT 500`,
  ).all<OpResponse<'getAutoevaluacionesReconocimientos'>[number]>();
  return reply<'getAutoevaluacionesReconocimientos'>(c, results);
});

async function camposReconocimiento(c: Context<AppEnv>) {
  const b = await readOpBody<'postAutoevaluacionesReconocimientos'>(c);
  const fecha = optionalDate(b.fecha, 'Cuándo') ?? fail(400, 'Di cuándo fue');
  const valido_hasta = optionalDate(b.valido_hasta, 'Hasta cuándo vale');
  if (valido_hasta !== null && valido_hasta < fecha) fail(400, 'No puede caducar antes de empezar');
  const documento_id = optionalId(b.documento_id, 'Documento');
  if (
    documento_id !== null &&
    !(await c.env.DB.prepare('SELECT 1 FROM documentos WHERE id = ? AND organizacion_id = ?')
      .bind(documento_id, orgDe(c.get('user')))
      .first())
  )
    fail(400, 'Ese documento no existe');
  return {
    tipo: oneOf(b.tipo, ['evaluacion', 'reconocimiento'] as const, 'Qué es'),
    ...{ titulo: text(b.titulo, 'el título', 160), entidad: text(b.entidad, 'quién lo da', 160), fecha, valido_hasta },
    ...{ alcance: optionalText(b.alcance, 1000), resultado: optionalText(b.resultado, 1000), documento_id },
  };
}
const reconocimiento = async (c: Context<AppEnv>) =>
  (await c.env.DB.prepare(
    `SELECT x.id, x.titulo FROM reconocimientos x WHERE x.id = ? AND ${filtroOrg(c.get('user'), 'x')}`,
  )
    .bind(param(c))
    .first<{ id: number; titulo: string }>()) ?? fail(404, 'Eso no existe');

autoevaluaciones.post('/reconocimientos', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const u = c.get('user');
  const f = await camposReconocimiento(c);
  const { meta } = await c.env.DB.prepare(
    `INSERT INTO reconocimientos (tipo, titulo, entidad, fecha, valido_hasta, alcance, resultado, documento_id,
       organizacion_id, creado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(...Object.values(f), orgDe(u), u.id)
    .run();
  return reply<'postAutoevaluacionesReconocimientos'>(c, { id: meta.last_row_id }, 201);
});

autoevaluaciones.put('/reconocimientos/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const { id } = await reconocimiento(c);
  const f = await camposReconocimiento(c);
  await c.env.DB.prepare(
    `UPDATE reconocimientos SET tipo = ?, titulo = ?, entidad = ?, fecha = ?, valido_hasta = ?, alcance = ?, resultado = ?,
       documento_id = ? WHERE id = ?`,
  )
    .bind(...Object.values(f), id)
    .run();
  return reply<'putAutoevaluacionesReconocimientosById'>(c, { ok: true });
});

autoevaluaciones.delete('/reconocimientos/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const x = await reconocimiento(c);
  await c.env.DB.prepare('DELETE FROM reconocimientos WHERE id = ?').bind(x.id).run();
  await auditar(c, {
    ...{ accion: 'reconocimiento.borrar', modulo: 'mejora', objeto: `reconocimiento:${x.id}`, detalle: x.titulo },
  }).run();
  return reply<'deleteAutoevaluacionesReconocimientosById'>(c, { ok: true });
});

// ── Una ──────────────────────────────────────────────────────────────────────────────────────────────────────────

const buscar = async (c: Context<AppEnv>): Promise<Guardada> =>
  (await c.env.DB.prepare(
    `SELECT ${COLUMNAS} FROM ${DESDE} WHERE x.id = ? AND x.estado <> 'descartada' AND ${filtroOrg(c.get('user'), 'x')}`,
  )
    .bind(param(c))
    .first<Guardada>()) ?? fail(404, 'Esa autoevaluación no existe');

const notasDe = async (db: D1Database, id: number) =>
  (
    await db
      .prepare(
        `SELECT ${COLUMNAS_NOTA} FROM autoevaluacion_notas n LEFT JOIN usuarios u ON u.id = n.usuario_id
         WHERE n.autoevaluacion_id = ? ORDER BY n.id LIMIT 5000`,
      )
      .bind(id)
      .all<Nota>()
  ).results;

/** Lo que falta para seguir, en palabras. */
function falta(x: Guardada, m: Modelo, ns: readonly Nota[]): string[] {
  if (x.estado === 'cerrada') return [];
  const consenso = x.estado === 'consenso' ? 1 : 0;
  const sin = m.criterios.filter((k) => !ns.some((n) => n.criterio === k.codigo && n.consenso === consenso));
  const que = consenso ? 'acordar la nota de' : 'que alguien puntúe';
  return sin.length ? [`${que} ${sin.map((k) => k.nombre).join(', ')}`] : [];
}

autoevaluaciones.get('/:id', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const x = await buscar(c);
  const m = modeloDe(x);
  const [ns, acciones, previa] = await Promise.all([
    notasDe(db, x.id),
    db
      .prepare(`SELECT ${COLUMNAS_ACCION} ${DESDE_ACCION} WHERE x.autoevaluacion_id = ? ORDER BY x.id LIMIT 500`)
      .bind(x.id)
      .all<Ficha['acciones'][number]>(),
    // La anterior hecha con el mismo modelo, aunque fuera otra versión.
    db
      .prepare(
        `SELECT ${COLUMNAS} FROM ${DESDE} WHERE ${filtroOrg(u, 'x')} AND x.estado = 'cerrada' AND x.id <> ?1
           AND COALESCE(m.nombre, '') = ?2 AND x.cerrada < ?3 ORDER BY x.cerrada DESC, x.id DESC LIMIT 1`,
      )
      .bind(x.id, x.modelo_nombre ?? '', x.cerrada ?? '9999')
      .first<Guardada>(),
  ]);
  const antes = previa ? acordadas(await notasDe(db, previa.id)) : null;
  const leer = (n: Nota) => ({
    ...{ usuario: n.usuario, puntos: puntosDe(n), nota: nota(puntosDe(n)) },
    ...{ evidencias: n.evidencias, fuertes: n.fuertes, mejorar: n.mejorar },
  });
  return reply<'getAutoevaluacionesById'>(c, {
    ...{ id: x.id, titulo: x.titulo, alcance: x.alcance, estado: x.estado, fecha_limite: x.fecha_limite },
    ...{ responsable_id: x.responsable_id, responsable: x.responsable, cerrada: x.cerrada, cerrada_por: x.cerrada_por },
    ...{ modelo_id: x.modelo_id, modelo: x.modelo_nombre ?? NOMBRE, version: x.modelo_numero ?? 0 },
    criterios: m.criterios.map((k) => {
      const suyas = ns.filter((n) => n.criterio === k.codigo);
      const personas = suyas.filter((n) => !n.consenso);
      const mia = personas.find((n) => n.usuario_id === u.id);
      const acordada = suyas.find((n) => n.consenso);
      const previos = antes?.get(k.codigo);
      return {
        ...{ ...k, preguntas: preguntas(m, k), personas: personas.length },
        mia: mia ? leer(mia) : null,
        // Hasta que se juntan, nadie ve las de los demás: si no, se copian.
        notas: x.estado === 'abierta' ? [] : personas.map(leer),
        acordada: acordada && x.estado !== 'abierta' ? leer(acordada) : null,
        antes: previos ? nota(previos) : null,
      };
    }),
    puntos: x.estado === 'abierta' ? null : total(m, acordadas(ns)),
    maximo: maximo(m),
    antes:
      previa && antes
        ? {
            id: previa.id,
            titulo: previa.titulo,
            puntos: total(modeloDe(previa), antes),
            maximo: maximo(modeloDe(previa)),
          }
        : null,
    ...{ acciones: acciones.results, falta: falta(x, m, ns), puede_planificar: tiene(u, 'ordenes.planificar') },
  });
});

async function campos(c: Context<AppEnv>, b: Record<string, unknown>, antes?: Guardada) {
  const responsable_id = optionalId(b.responsable_id, 'Responsable');
  if (responsable_id !== antes?.responsable_id) await comprobarPersona(c.env.DB, responsable_id, orgDe(c.get('user')));
  return {
    ...{ titulo: text(b.titulo, 'el título', 160), alcance: optionalText(b.alcance, 1000) },
    ...{ fecha_limite: optionalDate(b.fecha_limite, 'Para cuándo'), responsable_id },
  };
}

autoevaluaciones.post('/', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postAutoevaluaciones'>(c);
  const modelo_id = optionalId(b.modelo_id, 'Modelo');
  if (
    modelo_id !== null &&
    !(await db
      .prepare('SELECT 1 FROM excelencia_modelos WHERE id = ? AND organizacion_id = ?')
      .bind(modelo_id, orgDe(u))
      .first())
  )
    fail(400, 'Ese modelo no existe');
  const f = await campos(c, b);
  const { meta } = await db
    .prepare(
      `INSERT INTO autoevaluaciones (titulo, alcance, fecha_limite, responsable_id, modelo_id, organizacion_id, creado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(...Object.values(f), modelo_id, orgDe(u), u.id)
    .run();
  return reply<'postAutoevaluaciones'>(c, { id: meta.last_row_id }, 201);
});

autoevaluaciones.put('/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const x = await buscar(c);
  if (x.estado === 'cerrada') fail(409, 'Ya está terminada');
  const f = await campos(c, await readOpBody<'putAutoevaluacionesById'>(c), x);
  await c.env.DB.prepare(
    'UPDATE autoevaluaciones SET titulo = ?, alcance = ?, fecha_limite = ?, responsable_id = ? WHERE id = ?',
  )
    .bind(...Object.values(f), x.id)
    .run();
  return reply<'putAutoevaluacionesById'>(c, { ok: true });
});

/** Puntuar un criterio: cada uno el suyo, y al final el que se acuerda entre todos. */
autoevaluaciones.put('/:id/notas', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const x = await buscar(c);
  const consenso = x.estado === 'consenso';
  if (consenso) requirePermiso(c, 'ordenes.planificar');
  if (x.estado === 'cerrada') fail(409, 'Ya está terminada');
  const b = await readOpBody<'putAutoevaluacionesByIdNotas'>(c);
  // Quien tenía la página abierta desde antes creería que cambia la suya.
  if (b.consenso !== consenso)
    fail(
      409,
      consenso ? 'Ya se están acordando las notas: vuelve a abrir la página' : 'Todavía no se han juntado las notas',
    );
  const m = modeloDe(x);
  const k: Criterio =
    m.criterios.find((z) => z.codigo === b.criterio) ?? fail(400, 'Ese criterio no está en el modelo');
  const puntos = leerPuntos(b.puntos, preguntas(m, k).length);
  const evidencias = optionalText(b.evidencias, 2000);
  if (!evidencias && puntos.some((p) => p > 0)) fail(400, 'Di en qué te basas: sin eso, la nota tiene que ser 0');
  await db.batch([
    exigir(db, '(SELECT estado FROM autoevaluaciones WHERE id = ?) = ?', x.id, x.estado),
    db
      .prepare(
        `INSERT INTO autoevaluacion_notas (autoevaluacion_id, criterio, usuario_id, puntos, evidencias, fuertes, mejorar,
           consenso) VALUES (?, ?, ?, ?, ?, ?, ?, ${consenso ? 1 : 0})
         ON CONFLICT ${consenso ? '(autoevaluacion_id, criterio) WHERE consenso = 1' : '(autoevaluacion_id, criterio, usuario_id) WHERE consenso = 0'}
         DO UPDATE SET usuario_id = excluded.usuario_id, puntos = excluded.puntos, evidencias = excluded.evidencias,
           fuertes = excluded.fuertes, mejorar = excluded.mejorar, actualizada = datetime('now')`,
      )
      .bind(
        ...[x.id, k.codigo, u.id, JSON.stringify(puntos), evidencias],
        ...[optionalText(b.fuertes, 2000), optionalText(b.mejorar, 2000)],
      ),
  ]);
  return reply<'putAutoevaluacionesByIdNotas'>(c, { ok: true });
});

const PASOS: Record<'juntar' | 'cerrar', { de: Estado; a: Estado }> = {
  juntar: { de: 'abierta', a: 'consenso' },
  cerrar: { de: 'consenso', a: 'cerrada' },
};
autoevaluaciones.post('/:id/estado', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const x = await buscar(c);
  const b = await readOpBody<'postAutoevaluacionesByIdEstado'>(c);
  const accion = oneOf(b.accion, ['juntar', 'cerrar', 'volver', 'descartar'] as const, 'Qué se hace');
  let a: Estado | 'descartada';
  if (accion === 'juntar' || accion === 'cerrar') {
    if (PASOS[accion].de !== x.estado) fail(409, 'Alguien la ha cambiado mientras tanto: vuelve a abrirla');
    const f = falta(x, modeloDe(x), await notasDe(db, x.id));
    if (f.length) fail(409, `Falta ${f.join(' y ')}`);
    a = PASOS[accion].a;
  } else if (accion === 'volver') a = x.estado === 'cerrada' ? 'consenso' : 'abierta';
  else a = x.estado === 'cerrada' ? fail(409, 'Ya está terminada: no se puede quitar') : 'descartada';
  await db.batch([
    exigir(db, '(SELECT estado FROM autoevaluaciones WHERE id = ?) = ?', x.id, x.estado),
    db
      .prepare('UPDATE autoevaluaciones SET estado = ?, cerrada = ?, cerrada_por = ? WHERE id = ?')
      .bind(a, a === 'cerrada' ? nowStamp() : null, a === 'cerrada' ? c.get('user').id : null, x.id),
    ...(a === 'descartada'
      ? [
          db
            .prepare(
              `UPDATE acciones SET estado = 'descartada' WHERE autoevaluacion_id = ? AND estado IN ('pendiente', 'en_curso')`,
            )
            .bind(x.id),
        ]
      : []),
  ]);
  await auditar(c, {
    ...{ accion: 'autoevaluacion.estado', modulo: 'mejora', objeto: `autoevaluacion:${x.id}`, detalle: accion },
  }).run();
  return reply<'postAutoevaluacionesByIdEstado'>(c, { ok: true });
});
