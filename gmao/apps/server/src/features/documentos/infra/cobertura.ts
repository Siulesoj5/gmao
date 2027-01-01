import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { flag, oneOf, optionalId, param } from '../../../shared/http.ts';
import { type Tramo, valePara } from '../domain/aplica.ts';
import { type Alcance, cobertura, type Serie } from '../domain/cobertura.ts';
import { type TipoDocumento, TIPOS, valeHoy } from '../domain/documento.ts';
import { filtroDocumentos } from './acceso.ts';

/** Qué documentos no pueden faltar, en qué máquinas faltan, y a qué afecta cambiar uno. Se monta en /api/documentos. */
export const coberturas = new Hono<AppEnv>();

coberturas.get('/exigencias', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const activo = Number(c.req.query('activo_id')) || null;
  const [exigencias, maquinas, alcances, modelos, excluidas] = await Promise.all([
    db
      .prepare(
        `SELECT e.id, e.tipo, e.clase_id, k.nombre AS clase, e.solo_criticas, e.solo_con_plan FROM documento_exigencias e
         LEFT JOIN tax_clases k ON k.id = e.clase_id WHERE e.organizacion_id = ? ORDER BY e.tipo, k.nombre, e.id`,
      )
      .bind(orgDe(u))
      .all<{
        id: number;
        tipo: TipoDocumento;
        clase_id: number | null;
        clase: string | null;
        solo_criticas: number;
        solo_con_plan: number;
      }>(),
    db
      .prepare(
        `SELECT a.id, a.codigo, a.nombre, a.clase_id, a.modelo_id, a.numero_serie, a.criticidad,
           EXISTS (SELECT 1 FROM planes p WHERE p.activo_id = a.id AND p.activo = 1) AS con_plan FROM activos a
         WHERE a.estado != 'baja' AND ${filtroActivos(u)} AND (?1 IS NULL OR a.id = ?1) ORDER BY a.codigo`,
      )
      .bind(activo)
      .all<
        {
          id: number;
          codigo: string;
          nombre: string;
          clase_id: number | null;
          criticidad: string;
          con_plan: number;
        } & Serie
      >(),
    // Un documento caducado no cuenta: es como no tenerlo.
    db
      .prepare(
        `SELECT DISTINCT d.id, d.tipo, d.general, x.activo_id, x.clase_id FROM documentos d
         JOIN documento_revisiones r ON r.documento_id = d.id AND ${valeHoy('r')}
           AND (r.caduca IS NULL OR r.caduca >= date('now'))
         LEFT JOIN documento_ambitos x ON x.documento_id = d.id WHERE d.organizacion_id = ?`,
      )
      .bind(orgDe(u))
      .all<Pick<Alcance, 'id' | 'tipo' | 'activo_id' | 'clase_id'> & { general: number }>(),
    db
      .prepare(
        `SELECT x.documento_id, x.modelo_id, x.serie_desde, x.serie_hasta, x.prefijo, x.desde, x.hasta
         FROM documento_modelos x JOIN documentos d ON d.id = x.documento_id WHERE d.organizacion_id = ?`,
      )
      .bind(orgDe(u))
      .all<Tramo & { documento_id: number; modelo_id: number }>(),
    db
      .prepare(
        `SELECT x.documento_id, x.activo_id FROM documento_exclusiones x JOIN documentos d ON d.id = x.documento_id
         WHERE d.organizacion_id = ?`,
      )
      .bind(orgDe(u))
      .all<{ documento_id: number; activo_id: number }>(),
  ]);
  const hay = alcances.results.map((x) => ({
    ...{ ...x, general: x.general === 1 },
    modelos: modelos.results.filter((m) => m.documento_id === x.id),
    excluidas: new Set(excluidas.results.filter((e) => e.documento_id === x.id).map((e) => e.activo_id)),
  }));
  const suyas = maquinas.results.map((m) => ({ ...m, con_plan: m.con_plan === 1 }));
  return reply<'getDocumentosExigencias'>(
    c,
    exigencias.results.map((x) => {
      const e = { ...x, solo_criticas: x.solo_criticas === 1, solo_con_plan: x.solo_con_plan === 1 };
      const { obligadas, faltan } = cobertura(e, suyas, hay);
      return { ...e, maquinas: obligadas, faltan: faltan.map(({ id, codigo, nombre }) => ({ id, codigo, nombre })) };
    }),
  );
});

coberturas.post('/exigencias', async (c) => {
  requirePermiso(c, 'documentos.aprobar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'postDocumentosExigencias'>(c);
  const tipo = oneOf(b.tipo, TIPOS, 'Tipo');
  const clase = optionalId(b.clase_id, 'Clase');
  const criticas = flag(b.solo_criticas, false);
  const conPlan = flag(b.solo_con_plan, false);
  if (clase !== null && !(await db.prepare('SELECT 1 FROM tax_clases WHERE id = ?').bind(clase).first()))
    fail(400, 'Esa clase no existe');
  const ya = await db
    .prepare(
      `SELECT 1 FROM documento_exigencias WHERE organizacion_id = ? AND tipo = ? AND COALESCE(clase_id, 0) = ?
         AND solo_criticas = ? AND solo_con_plan = ?`,
    )
    .bind(org, tipo, clase ?? 0, criticas, conPlan)
    .first();
  if (ya) fail(409, 'Eso ya está puesto');
  const [alta] = await db.batch<{ id: number }>([
    db
      .prepare(
        `INSERT INTO documento_exigencias (organizacion_id, tipo, clase_id, solo_criticas, solo_con_plan, creado_por)
         VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(org, tipo, clase, criticas, conPlan, c.get('user').id),
    auditar(c, {
      accion: 'documento.exigencia',
      objeto: `documento_exigencia:${tipo}`,
      detalle: `no puede faltar: ${tipo}`,
    }),
  ]);
  return reply<'postDocumentosExigencias'>(c, { id: alta!.results[0]!.id }, 201);
});

coberturas.delete('/exigencias/:id', async (c) => {
  requirePermiso(c, 'documentos.aprobar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const e =
    (await db
      .prepare('SELECT id, tipo FROM documento_exigencias WHERE id = ? AND organizacion_id = ?')
      .bind(param(c), org)
      .first<{ id: number; tipo: string }>()) ?? fail(404, 'Eso ya no está');
  await db.batch([
    db.prepare('DELETE FROM documento_exigencias WHERE id = ? AND organizacion_id = ?').bind(e.id, org),
    auditar(c, {
      accion: 'documento.exigencia',
      objeto: `documento_exigencia:${e.tipo}`,
      detalle: `ya puede faltar: ${e.tipo}`,
    }),
  ]);
  return reply<'deleteDocumentosExigenciasById'>(c, { ok: true });
});

/** A qué afecta publicar otra revisión o retirarlo, antes de hacerlo. */
coberturas.get('/:id/afecta', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const d =
    (await db
      .prepare(`SELECT d.id FROM documentos d WHERE d.id = ? AND ${filtroDocumentos(u)}`)
      .bind(param(c))
      .first<{ id: number }>()) ?? fail(404, 'Ese documento no existe');
  const suyas = `a.estado != 'baja' AND ${filtroActivos(u)} AND ${valePara()}`;
  const r = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM activos a JOIN documentos d ON d.id = ?1 WHERE ${suyas}) AS maquinas,
         (SELECT COUNT(*) FROM activos a JOIN documentos d ON d.id = ?1 JOIN ordenes o ON o.activo_id = a.id
            AND o.estado IN ('asignada', 'en_curso', 'en_espera') WHERE ${suyas}) AS ordenes,
         (SELECT COUNT(*) FROM documento_revisiones r JOIN documento_copias k ON k.revision_id = r.id
            WHERE r.documento_id = ?1 AND k.recogida IS NULL) AS copias,
         (SELECT COUNT(*) FROM sgc_proceso_documentos p WHERE p.documento_id = ?1) AS procesos,
         (SELECT COUNT(DISTINCT n.norma_id) FROM norma_alcances n WHERE n.documento_id = ?1) AS normas`,
    )
    .bind(d.id)
    .first<{ maquinas: number; ordenes: number; copias: number; procesos: number; normas: number }>();
  return reply<'getDocumentosByIdAfecta'>(c, r!);
});
