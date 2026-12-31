import { duracion, type Tramo } from '../../calendario/domain/calendario.ts';
import type { Jornada } from './jornada.ts';

/** Si entre turno y turno se descansa lo que toca y si las horas pasan de lo que marca el convenio. */

export interface Reglas {
  /** Horas seguidas entre el final de una jornada y el principio de la siguiente. */
  descanso_h: number;
  /** Horas de trabajo en un día y en una semana. */
  dia_h: number;
  semana_h: number;
  /** Horas seguidas de descanso cada semana. */
  descanso_semana_h: number;
  fuente: string;
}

/**
 * Estatuto de los Trabajadores (Real Decreto Legislativo 2/2015): 12 horas entre jornadas y 9 al día (art. 34.3), 40 a la
 * semana de media en el año (art. 34.1) y día y medio seguido de descanso semanal (art. 37.1). El convenio puede mejorarlo.
 */
export const DE_LA_LEY: Reglas = {
  ...{ descanso_h: 12, dia_h: 9, semana_h: 40, descanso_semana_h: 36 },
  fuente: 'Estatuto de los Trabajadores, artículos 34 y 37',
};

export interface Llamada extends Tramo {
  dia: string;
}
export interface Pega {
  dia: string;
  que: 'descanso' | 'dia' | 'semana' | 'descanso_semana';
  horas: number;
  limite: number;
}

const HORA = 3_600_000;
const DIA = 24 * HORA;
type Trozo = [number, number];

const trozo = (dia: string, t: Tramo): Trozo => {
  const ini = Date.parse(`${dia}T${t.de}:00Z`);
  return [ini, ini + duracion(t) * 60_000];
};
/** El rato libre más largo entre dos momentos, en horas. */
function hueco(trozos: readonly Trozo[], desde: number, hasta: number): number {
  let [cursor, mayor] = [desde, 0];
  for (const [ini, fin] of trozos) {
    if (fin <= desde || ini >= hasta) continue;
    mayor = Math.max(mayor, ini - cursor);
    cursor = Math.max(cursor, fin);
  }
  return Math.max(mayor, hasta - cursor) / HORA;
}
const redondo = (n: number) => Math.round(n * 100) / 100;
const lunes = (dia: string) => Date.parse(dia) - ((new Date(dia).getUTCDay() + 6) % 7) * DIA;

/**
 * Lo que no cumple, por días. `dias` son seguidos y empiezan en lunes. Las llamadas cuentan como trabajo y cortan el
 * descanso. De los días sin horas de reloj (quien no tiene turno) solo se miran los totales.
 */
export function pegas(dias: readonly Jornada[], llamadas: readonly Llamada[], r: Reglas): Pega[] {
  const xs: Pega[] = [];
  const suyos = dias.map((d) => ({
    dia: d.dia,
    trozos: d.motivo === 'no_esta' ? [] : d.tramos.map((t) => trozo(d.dia, t)),
    horas: d.libres + llamadas.filter((l) => l.dia === d.dia).reduce((s, l) => s + duracion(l) / 60, 0),
  }));
  const todos = [...suyos.flatMap((d) => d.trozos), ...llamadas.map((l) => trozo(l.dia, l))].sort(
    (x, y) => x[0] - y[0],
  );
  let fin: number | null = null;
  for (const d of suyos) {
    if (d.horas > r.dia_h) xs.push({ dia: d.dia, que: 'dia', horas: redondo(d.horas), limite: r.dia_h });
    if (!d.trozos.length) continue;
    const empieza = d.trozos[0]![0];
    if (fin !== null) {
      const h = empieza <= fin ? 0 : hueco(todos, fin, empieza);
      if (h < r.descanso_h) xs.push({ dia: d.dia, que: 'descanso', horas: redondo(h), limite: r.descanso_h });
    }
    fin = Math.max(...d.trozos.map((t) => t[1]));
  }
  for (let i = 0; i + 7 <= suyos.length; i += 7) {
    const semana = suyos.slice(i, i + 7);
    const horas = semana.reduce((s, d) => s + d.horas, 0);
    const dia = semana[0]!.dia;
    if (horas > r.semana_h) xs.push({ dia, que: 'semana', horas: redondo(horas), limite: r.semana_h });
    // El descanso puede empezar en esta semana y acabar en la siguiente.
    const [ini, siguiente] = [lunes(dia), lunes(dia) + 7 * DIA];
    const enSemana = todos.filter((t) => t[1] > ini && t[0] < siguiente);
    if (!enSemana.length) continue;
    const ultimo = Math.max(...enSemana.map((t) => t[1]));
    const despues = todos.find((t) => t[0] >= ultimo)?.[0] ?? Infinity;
    const libre = Math.max(hueco(enSemana, ini, siguiente), ultimo < siguiente ? (despues - ultimo) / HORA : 0);
    if (libre < r.descanso_semana_h)
      xs.push({ dia, que: 'descanso_semana', horas: redondo(libre), limite: r.descanso_semana_h });
  }
  return xs.sort((x, y) => x.dia.localeCompare(y.dia));
}
