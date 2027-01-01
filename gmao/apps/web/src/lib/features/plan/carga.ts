import type { Respuesta } from '#lib/api/client.ts';
import { numero } from '#lib/ui/formato.ts';

export type Carga = Respuesta<'/api/plan/carga'>;
export type PeriodoCarga = Carga['periodos'][number];

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const dia = (f: string) => `${Number(f.slice(8))} ${MESES[Number(f.slice(5, 7)) - 1]}`;

/** Cómo se llama un periodo: «lun 4 ene», «4 ene – 10 ene» o «ene 2027». */
export function nombrePeriodo(p: { desde: string; hasta: string }, cada: Carga['cada']): string {
  if (cada === 'mes') return `${MESES[Number(p.desde.slice(5, 7)) - 1]} ${p.desde.slice(0, 4)}`;
  if (cada === 'dia') return `${DIAS[new Date(`${p.desde}T00:00:00Z`).getUTCDay()]} ${dia(p.desde)}`;
  return `${dia(p.desde)} – ${dia(p.hasta)}`;
}

/** Cómo va de horas un periodo. `reserva`: el % de la jornada que se deja libre para urgencias. */
export function comoVa(
  p: PeriodoCarga,
  reserva: number,
): { horas: number; texto: string; tono: '' | 'rojo' | 'ambar' } {
  const horas = Math.round((p.firme + p.sin_persona + p.previsto) * 100) / 100;
  if (!p.capacidad) return { horas, texto: horas ? 'No hay nadie ese tiempo' : 'Cerrado', tono: horas ? 'rojo' : '' };
  const sobra = Math.round((p.capacidad - horas) * 100) / 100;
  if (sobra < 0) return { horas, texto: `Sobran ${numero(-sobra, 1)} h de trabajo`, tono: 'rojo' };
  if (horas > p.capacidad * (1 - reserva / 100)) return { horas, texto: 'Sin hueco para urgencias', tono: 'ambar' };
  return { horas, texto: `Quedan ${numero(sobra, 1)} h libres`, tono: '' };
}
