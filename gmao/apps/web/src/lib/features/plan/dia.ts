/**
 * La línea de tiempo de un día del plan: como las órdenes no llevan hora, se colocan una detrás de otra desde el
 * principio de la jornada, primero las más urgentes, y lo que sobra de la jornada se enseña como hueco libre. Así
 * quien planifica ve de un vistazo si a cada persona le cabe lo que tiene ese día.
 */

export interface OrdenDia {
  id: number;
  prioridad: number;
  /** Con cuál se planifica, si no es la suya. */
  plan_prioridad?: number | null;
  horas_estimadas: number | null;
}

export interface Tramo<T> {
  orden: T;
  /** Horas desde el principio de la jornada. */
  desde: number;
  horas: number;
  sinEstimar: boolean;
}

/** Horas que ocupa en la línea una orden sin estimar: una, para que se vea y se pueda abrir. */
export const HORAS_SIN_ESTIMAR = 1;

/** La prioridad con la que se planifica. */
export const turnoDe = (o: Pick<OrdenDia, 'prioridad' | 'plan_prioridad'>) => o.plan_prioridad ?? o.prioridad;

/** Coloca las órdenes de una persona en su jornada, por prioridad (1 = urgente) y luego por número de orden. */
export function colocar<T extends OrdenDia>(ordenes: readonly T[], jornada: number) {
  const ordenadas = [...ordenes].sort((a, b) => turnoDe(a) - turnoDe(b) || a.id - b.id);
  const tramos: Tramo<T>[] = [];
  let t = 0;
  for (const o of ordenadas) {
    const sinEstimar = o.horas_estimadas === null;
    const horas = sinEstimar ? HORAS_SIN_ESTIMAR : Math.max(o.horas_estimadas ?? 0, 0.25);
    tramos.push({ orden: o, desde: t, horas, sinEstimar });
    t += horas;
  }
  const ocupadas = ordenadas.reduce((s, o) => s + (o.horas_estimadas ?? 0), 0);
  return { tramos, ocupadas, libre: Math.max(jornada - t, 0), fin: t };
}

/** «7:00», «13:30»: la hora del reloj a `h` horas del principio de la jornada. */
export function reloj(inicio: number, h: number): string {
  const minutos = Math.round((inicio + h) * 60);
  return `${Math.floor(minutos / 60)}:${String(minutos % 60).padStart(2, '0')}`;
}

/**
 * Dónde va la línea de «ahora», en tanto por ciento del ancho de la jornada, o null si es otro día o queda fuera.
 * `ahora` en horas del día (14,5 = 14:30).
 */
export function posicionAhora(ahora: number, inicio: number, horas: number): number | null {
  const x = (ahora - inicio) / horas;
  return x < 0 || x > 1 ? null : Math.round(x * 1000) / 10;
}
