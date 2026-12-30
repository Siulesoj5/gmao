import { sumarDias, sumarMeses } from '../../preventivo/domain/vencimiento.ts';

/** Contratos de mantenimiento y garantías: desde cuándo cubren, hasta cuándo y cuánto queda. Sin base de datos. */

export const CLASES = ['contrato', 'garantia'] as const;
export const ESTADOS = ['borrador', 'vigente', 'suspendida', 'terminada'] as const;
export type Estado = (typeof ESTADOS)[number];
export const PERIODOS_CUOTA = ['mes', 'trimestre', 'anio', 'unica'] as const;

/** Días antes del final en que se avisa, además del preaviso que pida el contrato. */
export const DIAS_AVISO = 30;

export interface Vigencia {
  estado: Estado;
  desde: string;
  hasta: string | null;
  renueva_meses: number | null;
  preaviso_dias: number;
  max_intervenciones: number | null;
}

/**
 * El periodo en el que está el día `hoy`: si se renueva sola, cada vez que se acaba uno empieza otro al día siguiente. El
 * final se cuenta siempre desde el primero, para que un contrato que acaba el 31 siga acabando a fin de mes.
 */
export function periodo(v: Vigencia, hoy: string): { desde: string; vence: string | null } {
  if (!v.hasta || !v.renueva_meses || v.estado === 'terminada') return { desde: v.desde, vence: v.hasta };
  let desde = v.desde;
  let vence = v.hasta;
  for (let i = 1; vence < hoy; i++) {
    desde = sumarDias(vence, 1);
    vence = sumarMeses(v.hasta, v.renueva_meses * i);
  }
  return { desde, vence };
}

/** El último día para decir que no se renueva, o el de acordarse de que se acaba. Null si no se acaba. */
export function avisarDesde(v: Vigencia, hoy: string): string | null {
  const { vence } = periodo(v, hoy);
  return vence && sumarDias(vence, -(v.preaviso_dias + DIAS_AVISO));
}

export type Situacion =
  'borrador' | 'sin_empezar' | 'vigente' | 'por_vencer' | 'agotada' | 'suspendida' | 'vencida' | 'terminada';

/** Cómo está el día `hoy`, con las intervenciones que ya se han usado en el periodo. */
export function situacion(v: Vigencia, usadas: number, hoy: string): Situacion {
  if (v.estado !== 'vigente') return v.estado;
  const { vence } = periodo(v, hoy);
  if (hoy < v.desde) return 'sin_empezar';
  if (vence && hoy > vence) return 'vencida';
  if (v.max_intervenciones !== null && usadas >= v.max_intervenciones) return 'agotada';
  const avisar = avisarDesde(v, hoy);
  return avisar && hoy >= avisar ? 'por_vencer' : 'vigente';
}

/** ¿Cubre lo que pasa ese día? `horasUso`, las que lleva la máquina; `maxHoras`, hasta cuántas cubre. */
export const cubre = (s: Situacion, horasUso: number, maxHoras: number | null): boolean =>
  (s === 'vigente' || s === 'por_vencer') && (maxHoras === null || horasUso <= maxHoras);

const VECES_AL_ANIO = { mes: 12, trimestre: 4, anio: 1, unica: 0 } as const;
/** Lo que cuesta al año en cuotas. Una cuota única no se repite. */
export const cuotaAnual = (cuota: number | null, cada: (typeof PERIODOS_CUOTA)[number] | null): number =>
  cuota && cada ? Math.round(cuota * VECES_AL_ANIO[cada] * 100) / 100 : 0;
