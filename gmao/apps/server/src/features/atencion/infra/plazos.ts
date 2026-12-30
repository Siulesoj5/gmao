import { notificar, type Notificacion } from '../../notificaciones/infra/notificar.ts';
import type { Hito } from '../domain/politica.ts';

const ACABADA = "('terminada', 'cerrada', 'cancelada')";

/**
 * Cuándo se cumplió un plazo (`h`) de la orden `o`, o NULL. Sale de lo que ya guarda la orden, así que deshacer un
 * cambio de estado o devolver un parte lo vuelve a dejar sin cumplir.
 */
export const CUMPLIDO = `CASE h.hito
  WHEN 'revisar' THEN CASE WHEN o.estado <> 'aviso' THEN (SELECT MAX(x.creado) FROM ordenes_historial x
    WHERE x.orden_id = o.id AND x.de = 'aviso' AND x.a <> 'aviso') END
  WHEN 'empezar' THEN o.inicio
  ELSE CASE WHEN o.estado IN ('terminada', 'cerrada') THEN o.fin END END`;

/** Cuándo vence lo siguiente que hay que hacer en la orden `o`. */
export const VENCE = `CASE WHEN o.estado NOT IN ${ACABADA} THEN (SELECT MIN(h.vence) FROM orden_plazos h
  WHERE h.orden_id = o.id AND h.sustituido IS NULL AND (${CUMPLIDO}) IS NULL) END`;

/** La política que vale en la organización `raiz`: la última suya o, si no tiene, la de la más cercana de arriba. */
export const POLITICA = (raiz: string) => `WITH RECURSIVE cadena (id, padre, n) AS (
    SELECT id, padre_id, 0 FROM organizaciones WHERE id = ${raiz}
    UNION ALL SELECT g.id, g.padre_id, c.n + 1 FROM organizaciones g JOIN cadena c ON g.id = c.padre WHERE c.n < 50),
  vale AS (SELECT p.id, p.matriz, p.organizacion_id, p.motivo, p.usuario_id, p.creada
    FROM cadena c JOIN politicas_atencion p
      ON p.id = (SELECT MAX(id) FROM politicas_atencion WHERE organizacion_id = c.id) ORDER BY c.n LIMIT 1)`;

/**
 * Pone los plazos de una avería según su prioridad de ahora, contados desde que se avisó. Los de otra prioridad que
 * estén sin cumplir quedan sustituidos, sin borrarse. `orden` es SQL: un número o la consulta que lo da.
 */
export const sentenciasPlazos = (db: D1Database, orden: string | number): D1PreparedStatement[] => [
  db.prepare(
    `UPDATE orden_plazos AS h SET sustituido = datetime('now')
     WHERE h.orden_id = ${orden} AND h.sustituido IS NULL
       AND EXISTS (SELECT 1 FROM ordenes o WHERE o.id = h.orden_id AND o.prioridad <> h.prioridad
         AND (${CUMPLIDO}) IS NULL)`,
  ),
  db.prepare(
    `INSERT INTO orden_plazos (orden_id, politica_id, hito, prioridad, vence)
     ${POLITICA(`(SELECT a.organizacion_id FROM ordenes o JOIN activos a ON a.id = o.activo_id WHERE o.id = ${orden})`)}
     SELECT o.id, h.politica_id, h.hito, h.prioridad, datetime(o.creada, '+' || h.minutos || ' minutes')
     FROM vale v JOIN politica_plazos h ON h.politica_id = v.id
       JOIN ordenes o ON o.id = ${orden} AND o.prioridad = h.prioridad
     WHERE o.tipo = 'correctiva' AND o.estado NOT IN ${ACABADA} AND (h.hito <> 'revisar' OR o.estado = 'aviso')
       AND (${CUMPLIDO}) IS NULL
       AND NOT EXISTS (SELECT 1 FROM orden_plazos y WHERE y.orden_id = o.id AND y.hito = h.hito AND y.sustituido IS NULL)`,
  ),
];

const QUE: Record<Hito, string> = { revisar: 'mirar el aviso', empezar: 'empezar', resolver: 'resolverla' };

/**
 * Avisa de los plazos de las averías abiertas: cuando queda la cuarta parte (si son de cuatro horas o más), cuando se
 * pasan y, un día después, a quien administra. Cada aviso lleva su clave, así que no se repite.
 */
export async function revisarPlazos(db: D1Database): Promise<number> {
  const { results } = await db
    .prepare(
      `SELECT * FROM (SELECT h.id, h.hito, o.id AS orden, o.titulo, o.asignado_id, a.codigo, a.organizacion_id,
         (unixepoch('now') - unixepoch(h.vence)) / 3600.0 AS pasado,
         (unixepoch(h.vence) - unixepoch(o.creada)) / 3600.0 AS total
       FROM orden_plazos h JOIN ordenes o ON o.id = h.orden_id JOIN activos a ON a.id = o.activo_id
       WHERE h.sustituido IS NULL AND o.estado NOT IN ${ACABADA} AND (${CUMPLIDO}) IS NULL)
       WHERE pasado >= 0 OR (total >= 4 AND -pasado <= total / 4)`,
    )
    .all<{
      id: number;
      hito: Hito;
      orden: number;
      titulo: string;
      asignado_id: number | null;
      codigo: string;
      organizacion_id: number;
      pasado: number;
      total: number;
    }>();
  const ns: Notificacion[] = [];
  for (const p of results) {
    const tarde = p.pasado >= 0;
    const comun = {
      organizacion: p.organizacion_id,
      tipo: 'plazo' as const,
      texto: `${p.codigo}: ${tarde ? 'se ha pasado' : 'se acaba'} el plazo para ${QUE[p.hito]}. ${p.titulo}`.slice(
        0,
        300,
      ),
      enlace: `/ordenes/${p.orden}`,
    };
    const clave = `plazo:${p.id}:${tarde ? 'pasado' : 'cerca'}`;
    ns.push({ ...comun, para: 'ordenes.planificar', clave });
    if (p.asignado_id !== null) ns.push({ ...comun, para: [p.asignado_id], clave });
    if (p.pasado >= 24) ns.push({ ...comun, para: 'usuarios.gestionar', clave: `plazo:${p.id}:un_dia` });
  }
  await notificar(db, ...ns);
  return ns.length;
}
