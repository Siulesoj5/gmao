import { fail } from '../../../shared/errors.ts';
import { isoDate, oneOf, optionalNumber, optionalText, text } from '../../../shared/http.ts';
import { ESPECIALIDADES } from '../../usuarios/domain/roles.ts';

/**
 * Cuándo toca un plan preventivo. Por calendario: cada N días desde la última vez. Por uso: cada N horas de
 * funcionamiento de la máquina desde la última vez. Más adelante habrá un tercer tipo, por vida consumida.
 */

export const FRECUENCIAS = ['dias', 'horas'] as const;
export type Frecuencia = (typeof FRECUENCIAS)[number];

export interface PlanVencimiento {
  frecuencia_tipo: Frecuencia;
  frecuencia_valor: number;
  /** AAAA-MM-DD */
  ultima_fecha: string;
  ultimas_horas: number;
}

/** Suma días a una fecha AAAA-MM-DD (en UTC, para que no influya el horario de verano). */
export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + Math.round(dias));
  return d.toISOString().slice(0, 10);
}

/** La próxima vez que toca: una fecha (por calendario) o unas horas de uso de la máquina (por uso). */
export function proxima(p: PlanVencimiento): { fecha: string | null; horas: number | null } {
  return p.frecuencia_tipo === 'dias'
    ? { fecha: sumarDias(p.ultima_fecha, p.frecuencia_valor), horas: null }
    : { fecha: null, horas: p.ultimas_horas + p.frecuencia_valor };
}

/** ¿Toca ya? `hoy` en AAAA-MM-DD; `horasUso`, el contador actual de la máquina. */
export function vencido(p: PlanVencimiento, horasUso: number, hoy: string): boolean {
  const n = proxima(p);
  return n.fecha !== null ? hoy >= n.fecha : horasUso >= (n.horas ?? Infinity);
}

export const camposPlan = (b: Record<string, unknown>) => {
  const frecuencia_tipo = oneOf(b.frecuencia_tipo, FRECUENCIAS, 'Tipo de frecuencia');
  const max = frecuencia_tipo === 'dias' ? 3650 : 100_000;
  return {
    titulo: text(b.titulo, 'el título', 160),
    instrucciones: optionalText(b.instrucciones, 4000),
    especialidad: b.especialidad ? oneOf(b.especialidad, ESPECIALIDADES, 'Especialidad') : '',
    frecuencia_tipo,
    frecuencia_valor: optionalNumber(b.frecuencia_valor, 'Frecuencia', 1, max) ?? fail(400, 'Falta la frecuencia'),
    ultima_fecha: b.ultima_fecha === undefined ? null : (isoDate(b.ultima_fecha) ?? fail(400, 'Fecha no válida')),
    ultimas_horas: optionalNumber(b.ultimas_horas, 'Horas de la última vez', 0, 1_000_000),
    activo: b.activo === undefined ? true : Boolean(b.activo),
  };
};
