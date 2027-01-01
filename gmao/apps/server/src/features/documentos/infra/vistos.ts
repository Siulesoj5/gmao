import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import type { TipoEvento } from '../domain/documento.ts';
import { filtroDocumentos } from './acceso.ts';

/** El visto bueno de otras personas antes de aprobar una revisión. Se monta en /api/documentos. */
export const vistos = new Hono<AppEnv>();

export interface Visto {
  id: number;
  revision_id: number;
  usuario_id: number;
  persona: string;
  orden: number;
  dado: string | null;
}
export const vistosDe = async (db: D1Database, documento: number): Promise<Visto[]> =>
  (
    await db
      .prepare(
        `SELECT v.id, v.revision_id, v.usuario_id, p.nombre AS persona, v.orden, v.dado FROM documento_revisiones r
         JOIN documento_vistos v ON v.revision_id = r.id JOIN usuarios p ON p.id = v.usuario_id
         WHERE r.documento_id = ? ORDER BY v.orden, p.nombre`,
      )
      .bind(documento)
      .all<Visto>()
  ).results;

/** A quién le toca: a los que faltan con el número más bajo. Si se pidió a todos a la vez, a todos los que faltan. */
export function aQuienToca<V extends Pick<Visto, 'orden' | 'dado'>>(todos: readonly V[]): V[] {
  const faltan = todos.filter((v) => !v.dado);
  const primero = Math.min(...faltan.map((v) => v.orden));
  return faltan.filter((v) => v.orden === primero);
}

/** Las personas a las que se pide, comprobadas: están en la organización y ninguna es quien lo envía. */
export async function leerRevisores(c: Context<AppEnv>, lista: unknown): Promise<number[]> {
  if (lista === undefined || lista === null) return [];
  if (!Array.isArray(lista) || !lista.every((x) => Number.isInteger(x))) return fail(400, 'Revisa a quién se lo pides');
  const ids = [...new Set(lista as number[])];
  if (!ids.length) return [];
  if (ids.length > 20) fail(400, 'Como mucho 20 personas');
  if (ids.includes(c.get('user').id)) fail(400, 'El visto bueno lo tiene que dar otra persona');
  const hay = await c.env.DB.prepare(
    `SELECT COUNT(DISTINCT u.id) AS n FROM usuarios u JOIN relaciones r ON r.usuario_id = u.id
     WHERE u.activo = 1 AND r.organizacion_id = ? AND r.estado = 'activa'
       AND (r.hasta IS NULL OR r.hasta > datetime('now')) AND u.id IN (SELECT value FROM json_each(?))`,
  )
    .bind(orgDe(c.get('user')), JSON.stringify(ids))
    .first<number>('n');
  if (hay !== ids.length) fail(400, 'Alguna de esas personas no está en la organización');
  return ids;
}

interface Ficha {
  id: number;
  codigo: string;
  titulo: string;
}

/** El aviso de que te toca mirarlo. No le llega a quien te sustituye: el visto bueno es de cada uno. */
export const avisarVisto = (db: D1Database, d: Ficha, numero: number, para: number[]): D1PreparedStatement[] =>
  sentenciasNotificar(db, {
    para,
    tipo: 'documento',
    texto: `Te piden tu visto bueno para ${d.codigo} «${d.titulo}», revisión ${numero}`,
    enlace: `/documentos/${d.id}`,
  });

/** Ya no falta ninguno: le toca a quien aprueba. */
const avisarAprobar = (c: Context<AppEnv>, d: Ficha, numero: number) =>
  sentenciasNotificar(c.env.DB, {
    para: 'documentos.aprobar',
    tipo: 'documento',
    texto: `Hay que aprobar ${d.codigo} «${d.titulo}», revisión ${numero}: ya tiene los vistos buenos`,
    enlace: `/documentos/${d.id}`,
    salvo: c.get('user').id,
    organizacion: orgDe(c.get('user')),
  });

interface EnRevision extends Ficha {
  version: number;
  revision: number;
  numero: number;
  enviada_por: number | null;
}
async function enRevision(c: Context<AppEnv>): Promise<{ d: EnRevision; todos: Visto[]; este: Visto }> {
  const db = c.env.DB;
  const d =
    (await db
      .prepare(
        `SELECT d.id, d.codigo, d.titulo, d.version, r.id AS revision, r.numero, r.enviada_por FROM documentos d
         JOIN documento_revisiones r ON r.documento_id = d.id AND r.estado = 'en_revision'
         WHERE d.id = ? AND ${filtroDocumentos(c.get('user'))}`,
      )
      .bind(param(c))
      .first<EnRevision>()) ?? fail(404, 'No hay ninguna revisión por aprobar');
  const todos = (await vistosDe(db, d.id)).filter((v) => v.revision_id === d.revision);
  const id = param(c, 'visto');
  return { d, todos, este: todos.find((v) => v.id === id) ?? fail(404, 'Ese visto bueno ya no se pide') };
}

const evento = (c: Context<AppEnv>, d: EnRevision, tipo: TipoEvento, motivo: string) =>
  c.env.DB.prepare(
    'INSERT INTO documento_eventos (documento_id, numero, tipo, motivo, usuario_id) VALUES (?, ?, ?, ?, ?)',
  ).bind(d.id, d.numero, tipo, motivo, c.get('user').id);

const sigue = (db: D1Database, d: EnRevision, v: Visto) => [
  exigir(db, "(SELECT estado FROM documento_revisiones WHERE id = ?) = 'en_revision'", d.revision),
  exigir(db, 'EXISTS (SELECT 1 FROM documento_vistos WHERE id = ? AND dado IS NULL)', v.id),
];

/** Cada uno da el suyo, cuando le toca. Si no le parece bien, se devuelve para corregir y se empieza otra vez. */
vistos.post('/:id/vistos/:visto', async (c) => {
  const db = c.env.DB;
  const { d, todos, este } = await enRevision(c);
  const b = await readOpBody<'postDocumentosByIdVistosByVisto'>(c);
  if (este.usuario_id !== c.get('user').id) fail(403, 'Ese visto bueno lo tiene que dar otra persona');
  if (este.dado) fail(409, 'Ya lo habías dado');
  const toca = aQuienToca(todos);
  if (!toca.includes(este)) fail(409, `Antes lo tiene que mirar ${toca.map((v) => v.persona).join(', ')}`);
  if (b.bien) {
    const despues = todos.map((v) => (v === este ? { ...v, dado: nowStamp() } : v));
    const ahora = aQuienToca(despues);
    const nuevos = ahora.filter((v) => v.orden !== este.orden).map((v) => v.usuario_id);
    await db.batch([
      ...sigue(db, d, este),
      db.prepare('UPDATE documento_vistos SET dado = ? WHERE id = ?').bind(nowStamp(), este.id),
      evento(c, d, 'visto', optionalText(b.comentario, 500)),
      ...(ahora.length ? [] : avisarAprobar(c, d, d.numero)),
      ...(nuevos.length ? avisarVisto(db, d, d.numero, nuevos) : []),
    ]);
  } else {
    const motivo = text(b.comentario, 'qué hay que corregir', 500);
    await db.batch([
      ...sigue(db, d, este),
      db.prepare('UPDATE documentos SET version = version + 1 WHERE id = ?').bind(d.id),
      db.prepare("UPDATE documento_revisiones SET estado = 'borrador' WHERE id = ?").bind(d.revision),
      db.prepare('DELETE FROM documento_vistos WHERE revision_id = ?').bind(d.revision),
      evento(c, d, 'devuelta', motivo),
      ...sentenciasNotificar(db, {
        para: d.enviada_por ? [d.enviada_por] : [],
        tipo: 'documento',
        texto: `Hay que corregir ${d.codigo} «${d.titulo}»: ${motivo}`,
        enlace: `/documentos/${d.id}`,
        organizacion: orgDe(c.get('user')),
      }),
    ]);
  }
  return reply<'postDocumentosByIdVistosByVisto'>(c, { ok: true });
});

/** Seguir sin el de alguien, por ejemplo porque no está. Lo decide quien aprueba y queda en el historial. */
vistos.delete('/:id/vistos/:visto', async (c) => {
  requirePermiso(c, 'documentos.aprobar');
  const db = c.env.DB;
  const { d, todos, este } = await enRevision(c);
  if (este.dado) fail(409, 'Ya lo ha dado');
  const quedan = todos.filter((v) => v !== este);
  const ahora = aQuienToca(quedan);
  const tocaba = aQuienToca(todos);
  const nuevos = ahora.filter((v) => !tocaba.includes(v)).map((v) => v.usuario_id);
  await db.batch([
    ...sigue(db, d, este),
    db.prepare('DELETE FROM documento_vistos WHERE id = ?').bind(este.id),
    evento(c, d, 'sin_visto', este.persona),
    ...(ahora.length ? [] : avisarAprobar(c, d, d.numero)),
    ...(nuevos.length ? avisarVisto(db, d, d.numero, nuevos) : []),
  ]);
  return reply<'deleteDocumentosByIdVistosByVisto'>(c, { ok: true });
});
