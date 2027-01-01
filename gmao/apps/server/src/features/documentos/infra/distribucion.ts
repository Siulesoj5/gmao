import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalDate, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { valeHoy } from '../domain/documento.ts';
import { filtroDocumentos } from './acceso.ts';

/** Quién tiene que leer lo que vale y qué copias en papel se han entregado. Se monta en /api/documentos. */
export const distribucion = new Hono<AppEnv>();

/** Días para leer una revisión nueva, si ya se pidió leer la de antes. */
const DIAS_LEER = 15;

/**
 * Pide leer las revisiones que valen hoy a quien tuvo que leer la de antes, y avisa a quien le falta alguna. Se puede
 * repetir sin que se pida ni se avise dos veces. Sin `documento`, lo hace con todos.
 */
export function sentenciasLecturas(db: D1Database, documento: number | null = null): D1PreparedStatement[] {
  return [
    db
      .prepare(
        `INSERT OR IGNORE INTO documento_lecturas (revision_id, usuario_id, pedida_por, antes_de)
         SELECT r.id, l.usuario_id, l.pedida_por, date('now', '+${DIAS_LEER} days') FROM documento_revisiones r
         JOIN documento_revisiones a ON a.documento_id = r.documento_id AND a.numero = (
           SELECT MAX(z.numero) FROM documento_revisiones z
           WHERE z.documento_id = r.documento_id AND z.numero < r.numero AND z.estado = 'publicada')
         JOIN documento_lecturas l ON l.revision_id = a.id AND l.quitada IS NULL
         JOIN usuarios u ON u.id = l.usuario_id AND u.activo = 1
         WHERE ${valeHoy('r')} AND (?1 IS NULL OR r.documento_id = ?1)`,
      )
      .bind(documento),
    db
      .prepare(
        `INSERT OR IGNORE INTO notificaciones (usuario_id, tipo, texto, enlace, clave)
         SELECT l.usuario_id, 'documento', substr(CASE WHEN l.antes_de < date('now')
             THEN 'Tenías que haber leído ' ELSE 'Tienes que leer ' END || d.codigo || ' «' || d.titulo || '»'
             || CASE WHEN l.antes_de >= date('now') THEN ' antes del ' || l.antes_de ELSE '' END, 1, 300),
           '/documentos/' || d.id,
           CASE WHEN l.antes_de < date('now') THEN 'leer_tarde:' ELSE 'leer:' END || r.id
         FROM documento_lecturas l JOIN documento_revisiones r ON r.id = l.revision_id
         JOIN documentos d ON d.id = r.documento_id JOIN usuarios u ON u.id = l.usuario_id AND u.activo = 1
         WHERE l.leido IS NULL AND l.quitada IS NULL AND ${valeHoy('r')} AND (?1 IS NULL OR d.id = ?1)`,
      )
      .bind(documento),
  ];
}

interface Actual {
  id: number;
  revision: number | null;
  numero: number | null;
}
async function buscar(c: Context<AppEnv>): Promise<Actual> {
  return (
    (await c.env.DB.prepare(
      `SELECT d.id, r.id AS revision, r.numero FROM documentos d
       LEFT JOIN documento_revisiones r ON r.documento_id = d.id AND ${valeHoy('r')}
       WHERE d.id = ? AND ${filtroDocumentos(c.get('user'))}`,
    )
      .bind(param(c))
      .first<Actual>()) ?? fail(404, 'Ese documento no existe')
  );
}
const loQueVale = (d: Actual): number => d.revision ?? fail(409, 'Ahora no vale ninguna revisión de este documento');

type R = OpResponse<'getDocumentosByIdDistribucion'>;

distribucion.get('/:id/distribucion', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const d = await buscar(c);
  const puede = tiene(u, 'documentos.editar');
  const [mia, lecturas, copias] = await Promise.all([
    db
      .prepare(
        'SELECT antes_de, leido FROM documento_lecturas WHERE revision_id = ? AND usuario_id = ? AND quitada IS NULL',
      )
      .bind(d.revision ?? 0, u.id)
      .first<NonNullable<R['mia']>>(),
    // Quién ha leído y quién no es cosa de quien lleva los documentos.
    puede
      ? db
          .prepare(
            `SELECT l.id, p.nombre AS persona, l.antes_de, l.leido FROM documento_lecturas l
             JOIN usuarios p ON p.id = l.usuario_id WHERE l.revision_id = ? AND l.quitada IS NULL
             ORDER BY l.leido IS NOT NULL, p.nombre`,
          )
          .bind(d.revision ?? 0)
          .all<R['lecturas'][number]>()
      : null,
    puede
      ? db
          .prepare(
            `SELECT k.id, k.numero, r.numero AS revision, k.donde, k.creado, p.nombre AS creado_por, k.recogida,
               ${valeHoy('r')} AS vale
             FROM documento_copias k JOIN documento_revisiones r ON r.id = k.revision_id
             LEFT JOIN usuarios p ON p.id = k.creado_por
             WHERE r.documento_id = ? ORDER BY k.recogida IS NOT NULL, k.numero`,
          )
          .bind(d.id)
          .all<Omit<R['copias'][number], 'vale'> & { vale: number }>()
      : null,
  ]);
  return reply<'getDocumentosByIdDistribucion'>(c, {
    revision: d.numero,
    mia,
    lecturas: lecturas?.results ?? [],
    copias: copias?.results.map((k) => ({ ...k, vale: k.vale === 1 })) ?? [],
    puede,
  });
});

distribucion.post('/:id/lecturas', async (c) => {
  requirePermiso(c, 'documentos.editar');
  const db = c.env.DB;
  const d = await buscar(c);
  const revision = loQueVale(d);
  const b = await readOpBody<'postDocumentosByIdLecturas'>(c);
  const personas = [...new Set((b.personas ?? []).map(Number))];
  if (!personas.length) fail(400, 'Elige quién lo tiene que leer');
  if (personas.length > 200) fail(400, 'Como mucho 200 personas de una vez');
  const antes = optionalDate(b.antes_de, 'Antes de cuándo');
  if (antes && antes < nowStamp().slice(0, 10)) fail(400, 'Esa fecha ya ha pasado');
  const lista = JSON.stringify(personas);
  const hay = await db
    .prepare(
      `SELECT COUNT(DISTINCT u.id) AS n FROM usuarios u JOIN relaciones r ON r.usuario_id = u.id
       WHERE u.activo = 1 AND r.organizacion_id = ? AND r.estado = 'activa'
         AND (r.hasta IS NULL OR r.hasta > datetime('now')) AND u.id IN (SELECT value FROM json_each(?))`,
    )
    .bind(orgDe(c.get('user')), lista)
    .first<number>('n');
  if (hay !== personas.length) fail(400, 'Alguna de esas personas no está en la organización');
  await db.batch([
    db
      .prepare(
        `INSERT INTO documento_lecturas (revision_id, usuario_id, antes_de, pedida_por)
         SELECT ?1, value, ?2, ?3 FROM json_each(?4) WHERE true
         ON CONFLICT (revision_id, usuario_id) DO UPDATE SET quitada = NULL, antes_de = excluded.antes_de`,
      )
      .bind(revision, antes, c.get('user').id, lista),
    ...sentenciasLecturas(db, d.id),
  ]);
  return reply<'postDocumentosByIdLecturas'>(c, { ok: true }, 201);
});

/** Lo que ya se ha leído no se quita: es la prueba de que se leyó. */
distribucion.delete('/:id/lecturas/:lectura', async (c) => {
  requirePermiso(c, 'documentos.editar');
  const d = await buscar(c);
  const r = await c.env.DB.prepare(
    `UPDATE documento_lecturas SET quitada = ? WHERE id = ? AND leido IS NULL AND quitada IS NULL
       AND revision_id IN (SELECT id FROM documento_revisiones WHERE documento_id = ?)`,
  )
    .bind(nowStamp(), param(c, 'lectura'), d.id)
    .run();
  if (!r.meta.changes) fail(409, 'Ya lo ha leído o ya no se le pide');
  return reply<'deleteDocumentosByIdLecturasByLectura'>(c, { ok: true });
});

/** Cada uno dice lo suyo, y de la revisión que tiene delante: si ha cambiado mientras leía, tiene que leer la nueva. */
distribucion.post('/:id/leido', async (c) => {
  const db = c.env.DB;
  const d = await buscar(c);
  const revision = loQueVale(d);
  if ((await readOpBody<'postDocumentosByIdLeido'>(c)).revision !== d.numero)
    fail(409, 'Ha salido una revisión nueva mientras lo leías: ábrelo otra vez');
  const r = await db
    .prepare(
      `UPDATE documento_lecturas SET leido = ? WHERE revision_id = ? AND usuario_id = ? AND leido IS NULL
         AND quitada IS NULL`,
    )
    .bind(nowStamp(), revision, c.get('user').id)
    .run();
  if (!r.meta.changes) fail(409, 'No te han pedido que lo leas, o ya dijiste que lo habías leído');
  return reply<'postDocumentosByIdLeido'>(c, { ok: true });
});

distribucion.post('/:id/copias', async (c) => {
  requirePermiso(c, 'documentos.editar');
  const db = c.env.DB;
  const d = await buscar(c);
  const revision = loQueVale(d);
  const donde = text((await readOpBody<'postDocumentosByIdCopias'>(c)).donde, 'dónde va a estar', 120);
  const r = await db
    .prepare(
      `INSERT INTO documento_copias (revision_id, numero, donde, creado_por)
       SELECT ?1, COALESCE(MAX(k.numero), 0) + 1, ?2, ?3 FROM documento_copias k
         JOIN documento_revisiones r ON r.id = k.revision_id WHERE r.documento_id = ?4 RETURNING id`,
    )
    .bind(revision, donde, c.get('user').id, d.id)
    .first<{ id: number }>();
  return reply<'postDocumentosByIdCopias'>(c, { id: r!.id }, 201);
});

distribucion.post('/:id/copias/:copia/recoger', async (c) => {
  requirePermiso(c, 'documentos.editar');
  const db = c.env.DB;
  const d = await buscar(c);
  const id = param(c, 'copia');
  const k =
    (await db
      .prepare(
        `SELECT k.recogida FROM documento_copias k JOIN documento_revisiones r ON r.id = k.revision_id
         WHERE k.id = ? AND r.documento_id = ?`,
      )
      .bind(id, d.id)
      .first<{ recogida: string | null }>()) ?? fail(404, 'Esa copia no existe');
  if (k.recogida) fail(409, 'Esa copia ya está recogida');
  await db.batch([
    exigir(db, '(SELECT recogida FROM documento_copias WHERE id = ?) IS NULL', id),
    db
      .prepare('UPDATE documento_copias SET recogida = ?, recogida_por = ? WHERE id = ?')
      .bind(nowStamp(), c.get('user').id, id),
  ]);
  return reply<'postDocumentosByIdCopiasByCopiaRecoger'>(c, { ok: true });
});
