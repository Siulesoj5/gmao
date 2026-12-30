/** Tareas automáticas: reglas sin base de datos. Ver docs/ingenieria/adr/0023-registro-de-tareas-automaticas.md. */

/** Pasado este tiempo, una ejecución sin terminar se da por interrumpida (Cloudflare no deja más de 15 minutos). */
export const MINUTOS_INTERRUMPIDA = 15;
/** Se ejecutan cada hora: si la última empezó hace más, algo va mal. */
export const MINUTOS_RETRASO = 130;
/** Fallos seguidos con los que se avisa a quien administra la instalación. */
export const FALLOS_PARA_AVISAR = 3;
export const DIAS_GUARDADAS = 30;

export type EstadoTarea = 'sin_ejecutar' | 'en_curso' | 'bien' | 'error' | 'interrumpida' | 'retrasada';

/** Cómo está una tarea según su última ejecución. Los sellos van en UTC con el formato de SQLite. */
export function estadoTarea(
  ultima: { estado: 'en_curso' | 'bien' | 'error'; inicio: string } | null,
  ahora: number,
): EstadoTarea {
  if (!ultima) return 'sin_ejecutar';
  const minutos = (ahora - Date.parse(`${ultima.inicio.replace(' ', 'T')}Z`)) / 60_000;
  if (ultima.estado === 'en_curso') return minutos >= MINUTOS_INTERRUMPIDA ? 'interrumpida' : 'en_curso';
  if (ultima.estado === 'error') return 'error';
  return minutos >= MINUTOS_RETRASO ? 'retrasada' : 'bien';
}

/** La hora a la que tocaba una ejecución programada, en UTC. */
export const ocurrenciaDe = (programada: Date): string => programada.toISOString().slice(0, 13);
