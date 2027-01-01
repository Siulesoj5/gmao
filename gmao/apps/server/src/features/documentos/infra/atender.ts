import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { flag, nowStamp, param } from '../../../shared/http.ts';
import { valeHoy } from '../domain/documento.ts';
import { filtroDocumentos } from './acceso.ts';

/** Lo que hay que atender de los documentos, junto. Se monta en /api/documentos. */
export const atender = new Hono<AppEnv>();

/** Con cuántos días se avisa de lo que va a caducar o toca revisar. */
const PRONTO = 30;
/** Un enlace que nadie ha mirado en estos días hay que volver a abrirlo. */
const DIAS_ENLACE = 180;
const TOPE = 100;

type Grupo = OpResponse<'getDocumentosAtender'>[number];
type Clave = Grupo['clave'];

const DE = 'FROM documento_revisiones r JOIN documentos d ON d.id = r.documento_id';
const FICHA = "'/documentos/' || d.id AS enlace";
const fila = (dato: string, fecha: string, enlace = FICHA) =>
  `SELECT d.codigo, d.titulo, ${dato} AS dato, ${fecha} AS fecha, ${enlace}`;
const MIRADO = `COALESCE(r.enlace_mirado, substr(r.publicada, 1, 10))`;

/** Cada consulta recibe la condición de los documentos que ve la persona y la de sus máquinas. */
const CONSULTAS: Record<Clave, (docs: string, maquinas: string) => string> = {
  caducados: (d) => `${fila("'Caducó'", 'r.caduca')} ${DE} WHERE ${d} AND ${valeHoy('r')} AND r.caduca < date('now')
    ORDER BY r.caduca`,
  ordenes: (
    d,
    m,
  ) => `${fila("'Orden ' || o.id || ': ' || o.titulo || ' (usa la revisión ' || r.numero || ')'", 'NULL', "'/ordenes/' || o.id AS enlace")}
    ${DE} JOIN orden_documentos x ON x.revision_id = r.id JOIN ordenes o ON o.id = x.orden_id
      JOIN activos a ON a.id = o.activo_id
    WHERE ${d} AND ${m} AND o.estado IN ('asignada', 'en_curso', 'en_espera') AND NOT ${valeHoy('r')}
    ORDER BY o.id`,
  enlaces_rotos: (d) => `${fila("'No funcionaba'", 'r.enlace_mirado')} ${DE}
    WHERE ${d} AND ${valeHoy('r')} AND r.enlace <> '' AND r.enlace_funciona = 0 ORDER BY r.enlace_mirado`,
  copias: (
    d,
  ) => `${fila("'Copia ' || k.numero || ' de la revisión ' || r.numero || ', en ' || k.donde", 'r.vigor_hasta')}
    ${DE} JOIN documento_copias k ON k.revision_id = r.id
    WHERE ${d} AND k.recogida IS NULL AND NOT ${valeHoy('r')} ORDER BY r.vigor_hasta, k.numero`,
  sin_leer: (
    d,
  ) => `${fila("CASE COUNT(*) WHEN 1 THEN 'Falta 1 persona' ELSE 'Faltan ' || COUNT(*) || ' personas' END", 'MIN(l.antes_de)')}
    ${DE} JOIN documento_lecturas l ON l.revision_id = r.id JOIN usuarios u ON u.id = l.usuario_id AND u.activo = 1
    WHERE ${d} AND ${valeHoy('r')} AND l.leido IS NULL AND l.quitada IS NULL
    GROUP BY d.id ORDER BY MIN(l.antes_de) IS NULL, MIN(l.antes_de)`,
  revisar: (
    d,
  ) => `${fila("CASE WHEN r.revisar < date('now') THEN 'Tocaba revisarlo' ELSE 'Toca revisarlo' END", 'r.revisar')}
    ${DE} WHERE ${d} AND ${valeHoy('r')} AND r.revisar <= date('now', '+${PRONTO} days') ORDER BY r.revisar`,
  caducan: (d) => `${fila("'Caduca'", 'r.caduca')} ${DE} WHERE ${d} AND ${valeHoy('r')}
    AND r.caduca BETWEEN date('now') AND date('now', '+${PRONTO} days') ORDER BY r.caduca`,
  enlaces_sin_mirar: (
    d,
  ) => `${fila("CASE WHEN r.enlace_mirado IS NULL THEN 'Nadie lo ha mirado' ELSE 'Se miró' END", MIRADO)}
    ${DE} WHERE ${d} AND ${valeHoy('r')} AND r.enlace <> '' AND COALESCE(r.enlace_funciona, 1) = 1
      AND ${MIRADO} < date('now', '-${DIAS_ENLACE} days') ORDER BY ${MIRADO}`,
};

atender.get('/atender', async (c) => {
  requirePermiso(c, 'documentos.editar');
  const db = c.env.DB;
  const u = c.get('user');
  const claves = Object.keys(CONSULTAS) as Clave[];
  const r = await db.batch<Grupo['lineas'][number]>(
    claves.map((k) => db.prepare(`${CONSULTAS[k](filtroDocumentos(u), filtroActivos(u))} LIMIT ${TOPE}`)),
  );
  return reply<'getDocumentosAtender'>(
    c,
    claves.map((clave, i) => ({ clave, lineas: r[i]!.results })),
  );
});

/** Alguien ha abierto el enlace al original y dice si funciona. */
atender.post('/:id/enlace', async (c) => {
  requirePermiso(c, 'documentos.editar');
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postDocumentosByIdEnlace'>(c);
  const r =
    (await db
      .prepare(
        `SELECT r.id, r.numero, r.enlace, d.codigo ${DE}
         WHERE d.id = ? AND r.id = ? AND r.estado = 'publicada' AND ${filtroDocumentos(u)}`,
      )
      .bind(param(c), Number(b.revision_id) || 0)
      .first<{ id: number; numero: number; enlace: string; codigo: string }>()) ?? fail(404, 'Esa revisión no existe');
  if (!r.enlace) fail(409, 'Esa revisión no tiene enlace');
  if (typeof b.funciona !== 'boolean') fail(400, 'Di si funciona');
  const funciona = flag(b.funciona, false);
  await db.batch([
    db
      .prepare(
        'UPDATE documento_revisiones SET enlace_mirado = ?, enlace_funciona = ?, enlace_mirado_por = ? WHERE id = ?',
      )
      .bind(nowStamp().slice(0, 10), funciona, u.id, r.id),
    auditar(c, {
      ...{ accion: 'documento.enlace', objeto: `documento:${String(param(c))}` },
      detalle: `${r.codigo}, revisión ${r.numero}: el enlace ${funciona ? 'funciona' : 'no funciona'}`,
    }),
  ]);
  return reply<'postDocumentosByIdEnlace'>(c, { ok: true });
});
