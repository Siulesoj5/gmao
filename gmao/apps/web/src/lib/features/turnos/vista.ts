import type { Respuesta } from '#lib/api/client.ts';
import { fecha, numero } from '#lib/ui/formato.ts';

/** Turnos, cambios de un día y guardias. */
export type Todo = Respuesta<'/api/turnos'>;
export type Turno = Todo['turnos'][number];
export type Tramo = Turno['semanas'][number][number][number];
export type Dia = Respuesta<'/api/turnos/mio'>['dias'][number];

export const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
export const GUARDIAS = { presencia: 'En el taller', localizable: 'En casa, localizable' } as const;
export const MOTIVOS = { no_esta: 'No está', cerrado: 'Cerrado', libra: 'Libra' } as const;

export const horasDe = (ts: readonly Tramo[]): string => ts.map((t) => `${t.de} a ${t.a}`).join(' y ') || 'Libra';

const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));

/** Las horas de una semana, sin los descansos. */
export const horasSemana = (semana: Turno['semanas'][number], pausa: number): number =>
  semana.reduce((s, dia) => {
    const m = dia.reduce((x, t) => x + minutos(t.a) - minutos(t.de) + (t.a <= t.de ? 1440 : 0), 0);
    return s + Math.max(0, m - (m ? pausa : 0));
  }, 0) / 60;

/** «Lunes a Viernes: 06:00 a 14:00. Sábado: 08:00 a 13:00»: los días seguidos con las mismas horas, juntos. */
export function resumen(semana: Turno['semanas'][number]): string {
  const grupos: { de: number; a: number; horas: string }[] = [];
  semana.forEach((ts, i) => {
    if (!ts.length) return;
    const horas = horasDe(ts);
    const ultimo = grupos.at(-1);
    if (ultimo && ultimo.a === i - 1 && ultimo.horas === horas) ultimo.a = i;
    else grupos.push({ de: i, a: i, horas });
  });
  return grupos.map((g) => `${DIAS[g.de]}${g.a > g.de ? ` a ${DIAS[g.a]!.toLowerCase()}` : ''}: ${g.horas}`).join('. ');
}

export const entre = (desde: string, hasta: string): string =>
  desde === hasta ? `el ${fecha(desde)}` : `del ${fecha(desde)} al ${fecha(hasta)}`;

/** Lo que hace alguien un día. */
export const loDelDia = (d: Dia): string =>
  d.motivo ? MOTIVOS[d.motivo] : d.tramos.length ? horasDe(d.tramos) : `${numero(d.horas)} h`;
