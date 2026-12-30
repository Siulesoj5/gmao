import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { requirePermiso, tiene } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { valeHoy } from '../../documentos/domain/documento.ts';
import type { Estado } from '../domain/estados.ts';
import { puedeVer } from './acceso.ts';
import { laboralesDe, sentenciasCrearOrden } from './crear.ts';
import { apunteHistorial, buscarOrden } from './d1-repo.ts';

/**
 * Lo que rodea al trabajo de una orden: cuándo ha estado parado y por qué, con qué documentos se hizo y qué orden termina
 * lo que quedó pendiente (ADR 0035). Se monta en /api/ordenes.
 */
export const seguimiento = new Hono<AppEnv>();

seguimiento.get('/:id/seguimiento', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const o = await buscarOrden(db, param(c), u);
  if (!(await puedeVer(c, o))) fail(404, 'Esa orden no existe');
  type R = OpResponse<'getOrdenesByIdSeguimiento'>;
  const [origen, siguen, esperas, documentos] = await Promise.all([
    db.prepare('SELECT sigue_a FROM ordenes WHERE id = ?').bind(o.id).first<{ sigue_a: number | null }>(),
    db
      .prepare('SELECT id, titulo, estado FROM ordenes WHERE sigue_a = ? ORDER BY id')
      .bind(o.id)
      .all<R['siguen'][number]>(),
    db
      .prepare(
        `SELECT e.id, e.motivo, e.detalle, e.desde, e.hasta, p.nombre AS usuario,
           ROUND((unixepoch(COALESCE(e.hasta, datetime('now'))) - unixepoch(e.desde)) / 3600.0, 2) AS horas
         FROM orden_esperas e LEFT JOIN usuarios p ON p.id = e.usuario_id WHERE e.orden_id = ? ORDER BY e.id`,
      )
      .bind(o.id)
      .all<R['esperas'][number]>(),
    tiene(u, 'documentos.ver')
      ? db
          .prepare(
            `SELECT d.id, d.codigo, d.titulo, r.numero,
               (SELECT v.numero FROM documento_revisiones v WHERE v.documento_id = d.id AND ${valeHoy('v')}) AS vigente
             FROM orden_documentos x JOIN documento_revisiones r ON r.id = x.revision_id
             JOIN documentos d ON d.id = r.documento_id WHERE x.orden_id = ? ORDER BY d.titulo`,
          )
          .bind(o.id)
          .all<R['documentos'][number]>()
      : { results: [] },
  ]);
  return reply<'getOrdenesByIdSeguimiento'>(c, {
    sigue_a: origen!.sigue_a,
    siguen: siguen.results,
    esperas: esperas.results,
    documentos: documentos.results,
  });
});

/**
 * Lo pendiente pasa a otra orden, para poder terminar esta con lo que sí se ha hecho. Las tareas sin marcar se copian a la
 * nueva y aquí quedan como «no aplica», con el número de la otra. La máquina parada no pasa: si sigue sin poder trabajar,
 * esta avería no ha terminado.
 */
seguimiento.post('/:id/continuacion', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const o = await buscarOrden(db, param(c), u);
  if (!['en_curso', 'en_espera'].includes(o.estado))
    fail(409, 'Solo se deja trabajo para otra orden mientras se está haciendo');
  const b = await readOpBody<'postOrdenesByIdContinuacion'>(c);
  const motivo = text(b.motivo, 'qué queda y por qué', 1000);
  const nueva = '(SELECT MAX(id) FROM ordenes)';
  const r = await db.batch<{ id: number }>([
    ...sentenciasCrearOrden(
      db,
      {
        ...{ activo_id: o.activo_id, tipo: o.tipo, modalidad: o.tipo === 'correctiva' ? 'diferido' : o.modalidad },
        ...{ prioridad: Math.max(o.prioridad, 2), estado: 'pendiente', solicitante_id: u.id },
        titulo: optionalText(b.titulo, 160) || `Terminar: ${o.titulo}`.slice(0, 160),
        descripcion: motivo,
        especialidad: o.especialidad,
        permiso: o.permiso,
        comentario: `Continúa la orden ${o.id}`,
      },
      await laboralesDe(db, o),
    ),
    exigir(db, '(SELECT estado FROM ordenes WHERE id = ?) = ?', o.id, o.estado),
    db.prepare(`UPDATE ordenes SET sigue_a = ? WHERE id = ${nueva}`).bind(o.id),
    db
      .prepare(
        `INSERT INTO orden_tareas (orden_id, posicion, texto, tipo, unidad, minimo, maximo)
         SELECT ${nueva}, posicion, texto, tipo, unidad, minimo, maximo FROM orden_tareas
         WHERE orden_id = ? AND resultado = ''`,
      )
      .bind(o.id),
    db
      .prepare(
        `UPDATE orden_tareas SET resultado = 'na', comentario = 'Pasa a la orden ' || ${nueva}, usuario_id = ?,
           hecho = datetime('now') WHERE orden_id = ? AND resultado = ''`,
      )
      .bind(u.id, o.id),
    apunteHistorial(
      db,
      o.id,
      u.id,
      o.estado as Estado,
      o.estado as Estado,
      `Queda trabajo para otra orden: ${motivo}`.slice(0, 1000),
    ),
  ]);
  return reply<'postOrdenesByIdContinuacion'>(c, { id: r[0]!.results[0]!.id }, 201);
});

/** Apunta la revisión que vale hoy de cada documento de la máquina, de su clase o de toda la organización. */
export const sentenciaFijarDocumentos = (db: D1Database, ordenId: number, activoId: number, org: number) =>
  db
    .prepare(
      `INSERT OR IGNORE INTO orden_documentos (orden_id, revision_id)
       SELECT ?1, r.id FROM documento_revisiones r JOIN documentos d ON d.id = r.documento_id JOIN activos a ON a.id = ?2
       WHERE d.organizacion_id = ?3 AND d.retirado IS NULL AND ${valeHoy('r')}
         AND (d.general = 1 OR EXISTS (SELECT 1 FROM documento_ambitos x WHERE x.documento_id = d.id
           AND (x.activo_id = a.id OR x.clase_id = a.clase_id)))`,
    )
    .bind(ordenId, activoId, org);
