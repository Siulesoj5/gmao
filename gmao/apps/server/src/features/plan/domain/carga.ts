/**
 * Carga de trabajo del plan semanal.
 *
 * - Capacidad diaria de una persona: sus horas por semana entre los 5 días laborables.
 * - Carga de un día: las horas estimadas de las órdenes que tiene programadas ese día.
 * - Cartera de trabajo (backlog): horas estimadas de todo lo pendiente entre la capacidad semanal del equipo, en
 *   semanas. Es la medida habitual de la planificación del mantenimiento (Palmer, «Maintenance Planning and
 *   Scheduling Handbook», 4.ª ed., McGraw-Hill, 2019): entre 2 y 4 semanas es una cartera sana; menos, el equipo va
 *   sobrado; más, no da abasto.
 */

export const DIAS_LABORABLES = 5;

export const capacidadDiaria = (horasSemana: number): number => Math.round((horasSemana / DIAS_LABORABLES) * 100) / 100;

export interface OrdenCarga {
  asignado_id: number | null;
  fecha_programada: string | null;
  horas_estimadas: number | null;
}

/** Horas programadas por persona y día: `carga[persona][fecha]`. Las órdenes sin estimar no suman. */
export function cargaPorDia(ordenes: OrdenCarga[]): Record<number, Record<string, number>> {
  const c: Record<number, Record<string, number>> = {};
  for (const o of ordenes) {
    if (!o.asignado_id || !o.fecha_programada) continue;
    const persona = (c[o.asignado_id] ??= {});
    persona[o.fecha_programada] =
      Math.round(((persona[o.fecha_programada] ?? 0) + (o.horas_estimadas ?? 0)) * 100) / 100;
  }
  return c;
}

/** Semanas de cartera: horas pendientes / capacidad semanal del equipo. null si no hay capacidad. */
export function semanasDeCartera(horasPendientes: number, capacidadSemanal: number): number | null {
  if (capacidadSemanal <= 0) return null;
  return Math.round((horasPendientes / capacidadSemanal) * 10) / 10;
}

/** Los días (AAAA-MM-DD) de `desde` a `hasta`, ambos incluidos. Como mucho, 62. */
export function diasEntre(desde: string, hasta: string): string[] {
  const out: string[] = [];
  const d = new Date(`${desde}T00:00:00Z`);
  const fin = new Date(`${hasta}T00:00:00Z`);
  while (d <= fin && out.length < 62) {
    out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

/** ¿Cae el día dentro de una ventana de parada? Las ventanas van de fecha a fecha (o de sello a sello). */
export const enVentana = (dia: string, v: { desde: string; hasta: string }): boolean =>
  dia >= v.desde.slice(0, 10) && dia <= v.hasta.slice(0, 10);
