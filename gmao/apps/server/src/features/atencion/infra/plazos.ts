import { notificar, type Notificacion } from '../../notificaciones/infra/notificar.ts';
import { nowStamp } from '../../../shared/http.ts';
import { minutosDeHorario, sumarHorario } from '../../calendario/domain/calendario.ts';
import { calendarioDe, calendarioPorId } from '../../calendario/infra/http.ts';
import { conPausas, type Hito } from '../domain/politica.ts';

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

/** ¿Está parado el plazo `h` porque la orden `o` espera algo que lo para? */
export const EN_PAUSA = `(h.hito = 'resolver' AND EXISTS (SELECT 1 FROM orden_esperas e
  WHERE e.orden_id = o.id AND e.hasta IS NULL AND e.pausa = 1 AND e.desde < h.vence))`;

/** Los plazos de su especialidad o, si para esa prioridad y ese paso no hay, el general. `h` es el plazo y `o`, la orden. */
const DE_SU_ESPECIALIDAD = `h.especialidad = CASE WHEN EXISTS (SELECT 1 FROM politica_plazos z
  WHERE z.politica_id = h.politica_id AND z.prioridad = h.prioridad AND z.hito = h.hito
    AND z.especialidad = o.especialidad)
  THEN o.especialidad ELSE '' END`;

/** Cuándo vence lo siguiente que hay que hacer en la orden `o`. */
export const VENCE = `CASE WHEN o.estado NOT IN ${ACABADA} THEN (SELECT MIN(h.vence) FROM orden_plazos h
  WHERE h.orden_id = o.id AND h.sustituido IS NULL AND (${CUMPLIDO}) IS NULL AND NOT ${EN_PAUSA}) END`;

/** La política que vale en la organización `raiz`: la última suya o, si no tiene, la de la más cercana de arriba. */
export const POLITICA = (raiz: string) => `WITH RECURSIVE cadena (id, padre, n) AS (
    SELECT id, padre_id, 0 FROM organizaciones WHERE id = ${raiz}
    UNION ALL SELECT g.id, g.padre_id, c.n + 1 FROM organizaciones g JOIN cadena c ON g.id = c.padre WHERE c.n < 50),
  vale AS (SELECT p.id, p.matriz, p.organizacion_id, p.motivo, p.usuario_id, p.creada, p.tope_a, p.pausan
    FROM cadena c JOIN politicas_atencion p
      ON p.id = (SELECT MAX(id) FROM politicas_atencion WHERE organizacion_id = c.id) ORDER BY c.n LIMIT 1)`;

/**
 * Cuándo vence cada plazo que solo cuenta el horario del taller, para una avería de la máquina `activo` avisada en
 * `creada`. Se calcula aquí porque SQLite no sabe de festivos ni de cambios de hora. Es JSON, para `sentenciasPlazos`.
 */
export async function vencimientosLaborales(db: D1Database, activo: number, creada: string): Promise<string> {
  const { results } = await db
    .prepare(
      `${POLITICA('(SELECT organizacion_id FROM activos WHERE id = ?1)')}
       SELECT h.politica_id, h.especialidad, h.prioridad, h.hito, h.minutos,
         (SELECT organizacion_id FROM activos WHERE id = ?1) AS organizacion
       FROM vale v JOIN politica_plazos h ON h.politica_id = v.id WHERE h.laboral = 1`,
    )
    .bind(activo)
    .all<{
      politica_id: number;
      especialidad: string;
      prioridad: number;
      hito: Hito;
      minutos: number;
      organizacion: number;
    }>();
  const k = results[0] ? await calendarioDe(db, results[0].organizacion) : null;
  if (!k) return '[]';
  return JSON.stringify(
    results.map((h) => ({
      ...{ politica: h.politica_id, especialidad: h.especialidad, prioridad: h.prioridad, hito: h.hito },
      ...{ calendario: k.id, vence: sumarHorario(k, creada, h.minutos) },
    })),
  );
}

/**
 * Pone los plazos de una avería según su prioridad de ahora, contados desde que se avisó. Los de otra prioridad que
 * estén sin cumplir quedan sustituidos, sin borrarse. `orden` es SQL: un número o la consulta que lo da.
 * `laborales` son los que da `vencimientosLaborales`; los demás se cuentan seguidos.
 */
export const sentenciasPlazos = (db: D1Database, orden: string | number, laborales: string): D1PreparedStatement[] => [
  db.prepare(
    `UPDATE orden_plazos AS h SET sustituido = datetime('now')
     WHERE h.orden_id = ${orden} AND h.sustituido IS NULL
       AND EXISTS (SELECT 1 FROM ordenes o WHERE o.id = h.orden_id AND o.prioridad <> h.prioridad
         AND (${CUMPLIDO}) IS NULL)`,
  ),
  db
    .prepare(
      `INSERT INTO orden_plazos (orden_id, politica_id, hito, prioridad, vence, calendario_id)
     ${POLITICA(`(SELECT a.organizacion_id FROM ordenes o JOIN activos a ON a.id = o.activo_id WHERE o.id = ${orden})`)}
     SELECT o.id, h.politica_id, h.hito, h.prioridad, COALESCE(j.value ->> 'vence', datetime(o.creada, '+' || h.minutos || ' minutes')),
       j.value ->> 'calendario'
     FROM vale v JOIN politica_plazos h ON h.politica_id = v.id
       JOIN ordenes o ON o.id = ${orden} AND o.prioridad = h.prioridad AND ${DE_SU_ESPECIALIDAD}
       LEFT JOIN json_each(?) j ON h.laboral = 1 AND j.value ->> 'politica' = h.politica_id
         AND j.value ->> 'especialidad' = h.especialidad AND j.value ->> 'prioridad' = h.prioridad AND j.value ->> 'hito' = h.hito
     WHERE o.tipo = 'correctiva' AND o.estado NOT IN ${ACABADA} AND (h.hito <> 'revisar' OR o.estado = 'aviso')
       AND (${CUMPLIDO}) IS NULL
       AND NOT EXISTS (SELECT 1 FROM orden_plazos y WHERE y.orden_id = o.id AND y.hito = h.hito AND y.sustituido IS NULL)`,
    )
    .bind(laborales),
];

/**
 * Vuelve a calcular el plazo de resolver con las esperas que lo han parado. Se puede repetir sin que cambie nada, así
 * que se llama después de reanudar, de deshacerlo o de cambiar la prioridad.
 */
export async function aplicarPausas(db: D1Database, orden: number): Promise<void> {
  const [plazo, { results: esperas }] = await Promise.all([
    db
      .prepare(
        `SELECT id, vence, COALESCE(sin_pausas, vence) AS base, calendario_id FROM orden_plazos
         WHERE orden_id = ? AND hito = 'resolver' AND sustituido IS NULL`,
      )
      .bind(orden)
      .first<{ id: number; vence: string; base: string; calendario_id: number | null }>(),
    db
      .prepare(
        'SELECT desde, hasta FROM orden_esperas WHERE orden_id = ? AND pausa = 1 AND hasta IS NOT NULL ORDER BY id',
      )
      .bind(orden)
      .all<{ desde: string; hasta: string }>(),
  ]);
  if (!plazo) return;
  const k = plazo.calendario_id === null ? null : await calendarioPorId(db, plazo.calendario_id);
  const ms = (x: string) => Date.parse(`${x.replace(' ', 'T')}Z`);
  const vence = conPausas(plazo.base, esperas, (v, desde, hasta) =>
    k ? sumarHorario(k, v, minutosDeHorario(k, desde, hasta)) : nowStamp(new Date(ms(v) + ms(hasta) - ms(desde))),
  );
  if (vence !== plazo.vence)
    await db
      .prepare('UPDATE orden_plazos SET vence = ?1, sin_pausas = CASE WHEN ?1 = ?2 THEN NULL ELSE ?2 END WHERE id = ?3')
      .bind(vence, plazo.base, plazo.id)
      .run();
}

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
       WHERE h.sustituido IS NULL AND o.estado NOT IN ${ACABADA} AND (${CUMPLIDO}) IS NULL AND NOT ${EN_PAUSA})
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
