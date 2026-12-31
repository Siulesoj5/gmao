import type { Estado } from '../../ordenes/domain/estados.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';

/**
 * La semana acordada y si se cumple.
 *
 * Cumplimiento del programa: órdenes acordadas que se terminaron dentro de su semana, entre todas las acordadas
 * (Palmer, «Maintenance Planning and Scheduling Handbook», 4.ª ed., McGraw-Hill, 2019). Lo acordado no cambia al mover
 * o cancelar una orden: las canceladas cuentan como no hechas y se enseñan aparte.
 */

/** El lunes de la semana de un día (`YYYY-MM-DD`). */
export const lunesDe = (dia: string): string => sumarDias(dia, -((new Date(dia).getUTCDay() + 6) % 7));

/** El día en que cae un momento guardado en UTC, con el reloj de la zona. */
export const diaEn = (zona: string, sello: string): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit' }).format(
    new Date(`${sello.replace(' ', 'T')}Z`),
  );

/**
 * Con cuál se mide: el último acuerdo de antes de empezar la semana o, si se acordó ya empezada, el primero. Así,
 * volver a acordarla a media semana no mejora el resultado. `acuerdos` va por orden de creación.
 */
export const acuerdoQueVale = <T extends { dia: string }>(acuerdos: readonly T[], lunes: string): T | undefined =>
  acuerdos.findLast((a) => a.dia < lunes) ?? acuerdos[0];

export type Resultado = 'hecha' | 'tarde' | 'cancelada' | 'pendiente';

/** Cómo acabó una orden acordada. `fin`: el día en que se terminó. */
export function resultado(o: { estado: Estado; fin: string | null }, domingo: string): Resultado {
  if (o.estado === 'cancelada') return 'cancelada';
  if (o.fin === null || !['terminada', 'cerrada'].includes(o.estado)) return 'pendiente';
  return o.fin <= domingo ? 'hecha' : 'tarde';
}

/** Tanto por ciento entero, o null si no hay de qué. */
export const porcentaje = (parte: number, total: number): number | null =>
  total > 0 ? Math.round((parte / total) * 100) : null;

export type Falta = 'persona' | 'horas' | 'permiso' | 'gasto' | 'material' | 'freno';

/** Lo que le falta a una orden para poder hacerse. Vacío: no falta nada de lo que el programa puede comprobar. */
export function queFalta(o: {
  estado: string;
  asignado_id: number | null;
  horas_estimadas: number | null;
  permiso: string;
  permiso_autorizado: string | null;
  sin_gasto: boolean;
  sin_material: number;
  frenos: number;
}): Falta[] {
  const f: Falta[] = [];
  if (!o.asignado_id) f.push('persona');
  if (o.horas_estimadas === null) f.push('horas');
  if (o.permiso && !o.permiso_autorizado) f.push('permiso');
  if (o.sin_gasto && ['pendiente', 'asignada'].includes(o.estado)) f.push('gasto');
  if (o.sin_material) f.push('material');
  if (o.frenos) f.push('freno');
  return f;
}
