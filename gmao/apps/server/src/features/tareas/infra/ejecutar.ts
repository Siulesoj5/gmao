import { esCupoAgotado } from '../../../shared/errors.ts';
import { nowStamp } from '../../../shared/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { ORGANIZACION_CENTRAL } from '../../usuarios/domain/roles.ts';
import { DIAS_GUARDADAS, FALLOS_PARA_AVISAR, MINUTOS_INTERRUMPIDA } from '../domain/reglas.ts';

export interface TareaEjecutable {
  id: string;
  nombre: string;
  /** Hace el trabajo y devuelve cuántas cosas ha hecho. Tiene que poder repetirse sin duplicar nada. */
  run(): Promise<number>;
}

const esperar = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
const aError = (e: unknown): Error => (e instanceof Error ? e : new Error(String(e)));

/**
 * Ejecuta una tarea y deja apuntado cómo ha ido. No la hace si ya se hizo esa ocurrencia o si hay otra en marcha. Si
 * falla, lo intenta una vez más a los pocos segundos (salvo que se haya gastado el cupo del día); si tampoco, queda el
 * error y vuelve a tocar a la hora siguiente. A los tres fallos seguidos avisa a quien administra la instalación.
 */
export async function ejecutarTarea(
  db: D1Database,
  t: TareaEjecutable,
  ocurrencia: string,
  o: { pedidaPor?: number; pausa?: number } = {},
): Promise<'bien' | 'error' | 'omitida'> {
  const alta = await db
    .prepare(
      `INSERT INTO tareas_ejecuciones (tarea, ocurrencia, pedida_por) SELECT ?1, ?2, ?3
       WHERE NOT EXISTS (SELECT 1 FROM tareas_ejecuciones WHERE tarea = ?1 AND estado = 'en_curso'
         AND inicio > datetime('now', ?4)) ON CONFLICT DO NOTHING`,
    )
    .bind(t.id, ocurrencia, o.pedidaPor ?? null, `-${MINUTOS_INTERRUMPIDA} minutes`)
    .run();
  if (!alta.meta.changes) return 'omitida';

  const inicio = Date.now();
  let intentos = 1;
  let hechas: number | null = null;
  let error: Error | null;
  for (; ; intentos++) {
    try {
      hechas = await t.run();
      error = null;
      break;
    } catch (e) {
      error = aError(e);
      console.error(`Error en «${t.nombre}»`, error);
      if (intentos === 2 || esCupoAgotado(error)) break;
      await esperar(o.pausa ?? 5_000);
    }
  }
  const estado = error ? 'error' : 'bien';
  await db
    .prepare(
      `UPDATE tareas_ejecuciones SET estado = ?, intentos = ?, fin = ?, duracion_ms = ?, hechas = ?, error = ?
       WHERE tarea = ? AND ocurrencia = ?`,
    )
    .bind(
      estado,
      intentos,
      nowStamp(),
      Date.now() - inicio,
      hechas,
      (error?.message ?? '').slice(0, 300),
      t.id,
      ocurrencia,
    )
    .run();
  if (error) await avisarSiSigueFallando(db, t);
  return estado;
}

async function avisarSiSigueFallando(db: D1Database, t: TareaEjecutable): Promise<void> {
  const r = await db
    .prepare(
      `SELECT COUNT(*) AS fallos, MIN(inicio) AS desde FROM tareas_ejecuciones WHERE tarea = ?1 AND estado = 'error'
         AND inicio > COALESCE((SELECT MAX(inicio) FROM tareas_ejecuciones WHERE tarea = ?1 AND estado = 'bien'), '')`,
    )
    .bind(t.id)
    .first<{ fallos: number; desde: string }>();
  if (!r || r.fallos < FALLOS_PARA_AVISAR) return;
  await db.batch(
    sentenciasNotificar(db, {
      para: 'ajustes.gestionar',
      organizacion: ORGANIZACION_CENTRAL,
      tipo: 'alarma',
      texto: `La tarea automática «${t.nombre}» lleva ${r.fallos} fallos seguidos`,
      enlace: '/configuracion',
      // Un solo aviso por racha de fallos.
      clave: `tarea:${t.id}:${r.desde}`,
    }),
  );
}

export const olvidarEjecuciones = async (db: D1Database): Promise<number> =>
  (
    await db
      .prepare(`DELETE FROM tareas_ejecuciones WHERE inicio < datetime('now', ?)`)
      .bind(`-${DIAS_GUARDADAS} days`)
      .run()
  ).meta.changes;
