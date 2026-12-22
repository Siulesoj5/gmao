import { fail } from '../../../shared/errors.ts';
import { isoDate, oneOf, optionalId, optionalNumber, optionalText, text } from '../../../shared/http.ts';

/** Reglas de los componentes montados en las máquinas, sin base de datos. */

/** Por qué se quita: solo si es por fallo se sabe cuánto dura de verdad la pieza. */
export const MOTIVOS = ['fallo', 'preventivo', 'otro'] as const;
export type Motivo = (typeof MOTIVOS)[number];

const redondear = (n: number) => Math.round(n * 100) / 100;

/**
 * Horas que lleva (o que duró) una pieza: lo que ha marcado el contador de la máquina desde que se montó hasta que se
 * quitó (o hasta ahora) más las que ya traía si no era nueva.
 */
export const horasDePieza = (
  p: { horas_montaje: number; horas_previas: number; horas_desmontaje: number | null },
  horasMaquina: number,
): number => redondear(Math.max(0, (p.horas_desmontaje ?? horasMaquina) - p.horas_montaje) + p.horas_previas);

const MAX_HORAS = 10_000_000;

/** Una fecha que ya ha pasado o es hoy (con un día de margen, porque «hoy» depende del huso de cada uno). */
export function fechaPasada(v: unknown, campo: string, ahora = new Date()): string {
  const f = isoDate(v) ?? fail(400, `${campo}: fecha no válida`);
  if (f > new Date(ahora.getTime() + 86_400_000).toISOString().slice(0, 10))
    fail(400, `${campo}: no puede ser un día que no ha llegado`);
  return f;
}

export const camposComponente = (b: Record<string, unknown>) => ({
  nombre: text(b.nombre, 'el nombre de la pieza', 160),
  elemento_id: optionalId(b.elemento_id, 'Elemento'),
  repuesto_id: optionalId(b.repuesto_id, 'Repuesto'),
  numero_serie: optionalText(b.numero_serie, 80),
  montado: fechaPasada(b.montado, 'Montado el'),
  horas_montaje: optionalNumber(b.horas_montaje, 'Horas al montarlo', 0, MAX_HORAS),
  horas_previas: optionalNumber(b.horas_previas, 'Horas que ya traía', 0, MAX_HORAS) ?? 0,
  notas: optionalText(b.notas, 1000),
});

export function camposDesmontaje(b: Record<string, unknown>, montado: string) {
  const desmontado = fechaPasada(b.desmontado, 'Quitado el');
  if (desmontado < montado) fail(400, 'No se puede quitar antes de montarlo');
  return {
    desmontado,
    motivo: oneOf(b.motivo, MOTIVOS, 'Motivo'),
    horas_desmontaje: optionalNumber(b.horas_desmontaje, 'Horas al quitarlo', 0, MAX_HORAS),
  };
}

/** El contador de la máquina no baja: al quitar una pieza marca al menos lo que al montarla, y nunca más que ahora. */
export function comprobarContador(montaje: number, desmontaje: number | null, ahora: number): void {
  const tope = `${ahora.toLocaleString('es-ES')} h, lo que lleva la máquina`;
  if (montaje > ahora || (desmontaje ?? 0) > ahora) fail(400, `Las horas no pueden pasar de ${tope}`);
  if (desmontaje !== null && desmontaje < montaje) fail(400, 'Al quitarlo hay menos horas que al montarlo');
}
