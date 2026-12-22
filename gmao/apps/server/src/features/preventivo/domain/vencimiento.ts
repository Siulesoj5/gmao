import { fail } from '../../../shared/errors.ts';
import { isoDate, oneOf, optionalInteger, optionalNumber, optionalText, text } from '../../../shared/http.ts';

/**
 * Cuándo toca un plan de mantenimiento preventivo predeterminado o sistemático (UNE-EN 13306:2018, 7.3). Por
 * calendario: cada N días o cada N meses desde la última vez (las inspecciones obligatorias se cuentan en meses, como
 * en sus reglamentos). Por uso: cada N horas de funcionamiento de la máquina desde la última vez. Más adelante habrá
 * otro tipo, por vida consumida. El preventivo basado en la condición y el predictivo
 * están en `condicion.ts`.
 */

export const FRECUENCIAS = ['dias', 'meses', 'horas'] as const;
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

/**
 * Suma meses de calendario a una fecha AAAA-MM-DD. Si el día no existe en el mes de llegada, se queda en el último
 * día de ese mes (31 de enero + 1 mes = 28 de febrero, o 29 en año bisiesto).
 */
export function sumarMeses(fecha: string, meses: number): string {
  const [a, m, d] = fecha.split('-').map(Number) as [number, number, number];
  const total = a * 12 + (m - 1) + Math.round(meses);
  const anio = Math.floor(total / 12);
  const mes = total - anio * 12;
  const ultimo = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
  return `${String(anio).padStart(4, '0')}-${String(mes + 1).padStart(2, '0')}-${String(Math.min(d, ultimo)).padStart(2, '0')}`;
}

/** La próxima vez que toca: una fecha (por calendario) o unas horas de uso de la máquina (por uso). */
export function proxima(p: PlanVencimiento): { fecha: string | null; horas: number | null } {
  if (p.frecuencia_tipo === 'dias') return { fecha: sumarDias(p.ultima_fecha, p.frecuencia_valor), horas: null };
  if (p.frecuencia_tipo === 'meses') return { fecha: sumarMeses(p.ultima_fecha, p.frecuencia_valor), horas: null };
  return { fecha: null, horas: p.ultimas_horas + p.frecuencia_valor };
}

/**
 * «Saltar esta vez»: se da por hecha la próxima vez sin hacerla, así el plan vuelve a tocar un periodo después.
 * La última vez pasa a ser la próxima que tocaba (la fecha o las horas); el resto del plan no cambia.
 */
export function saltarVez(p: PlanVencimiento): Pick<PlanVencimiento, 'ultima_fecha' | 'ultimas_horas'> {
  const n = proxima(p);
  return n.fecha !== null
    ? { ultima_fecha: n.fecha, ultimas_horas: p.ultimas_horas }
    : { ultima_fecha: p.ultima_fecha, ultimas_horas: n.horas ?? p.ultimas_horas };
}

/** ¿Toca ya? `hoy` en AAAA-MM-DD; `horasUso`, el contador actual de la máquina. */
export function vencido(p: PlanVencimiento, horasUso: number, hoy: string): boolean {
  const n = proxima(p);
  return n.fecha !== null ? hoy >= n.fecha : horasUso >= (n.horas ?? Infinity);
}

export const camposPlan = (b: Record<string, unknown>) => {
  const frecuencia_tipo = oneOf(b.frecuencia_tipo, FRECUENCIAS, 'Tipo de frecuencia');
  const max = frecuencia_tipo === 'dias' ? 3650 : frecuencia_tipo === 'meses' ? 240 : 100_000;
  return {
    titulo: text(b.titulo, 'el título', 160),
    instrucciones: optionalText(b.instrucciones, 4000),
    frecuencia_tipo,
    frecuencia_valor: optionalInteger(b.frecuencia_valor, 'Frecuencia', 1, max) ?? fail(400, 'Falta la frecuencia'),
    ultima_fecha: b.ultima_fecha === undefined ? null : (isoDate(b.ultima_fecha) ?? fail(400, 'Fecha no válida')),
    ultimas_horas: optionalNumber(b.ultimas_horas, 'Horas de la última vez', 0, 1_000_000),
    activo: b.activo === undefined ? true : Boolean(b.activo),
  };
};
