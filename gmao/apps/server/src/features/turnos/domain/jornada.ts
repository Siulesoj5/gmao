import { type Calendario, duracion, leerTramos, type Tramo, tramosDe } from '../../calendario/domain/calendario.ts';
import { capacidadDiaria } from '../../plan/domain/carga.ts';
import { fail } from '../../../shared/errors.ts';

/** Cuántas horas trabaja una persona un día y con cuántas se puede contar. */

export interface Asignado {
  /** Primer y último día con ese turno. */
  desde: string;
  hasta: string | null;
  /** En qué semana del turno empezó, desde 0. */
  semana: number;
  semanas: Tramo[][][];
  pausa_min: number;
  festivos: number;
}

export interface Persona {
  horas_semana: number;
  turnos: readonly Asignado[];
  cambios: readonly { dia: string; tramos: Tramo[] }[];
  ausencias: readonly { desde: string; hasta: string }[];
  /** Reuniones, cursos y otras tareas que no son órdenes, con las horas que llevan en total. */
  ocupaciones?: readonly { desde: string; hasta: string; horas: number }[];
}

export interface Jornada {
  dia: string;
  tramos: Tramo[];
  /** Las horas de su turno. */
  horas: number;
  /** Las que se van en reuniones, cursos y otras tareas. */
  otras: number;
  /** Con las que se puede contar: sin el descanso, las otras tareas ni los días que no está. */
  libres: number;
  motivo: 'no_esta' | 'cerrado' | 'libra' | null;
}

const DIA = 86_400_000;
const deSemana = (dia: string) => (new Date(dia).getUTCDay() + 6) % 7;
const lunes = (dia: string) => Date.parse(dia) - deSemana(dia) * DIA;
const redondo = (n: number) => Math.round(n * 100) / 100;

/** Qué semana del turno toca ese día, desde 0. Cambia cada lunes. */
export const semanaDelTurno = (t: Pick<Asignado, 'desde' | 'semana' | 'semanas'>, dia: string): number =>
  (t.semana + Math.round((lunes(dia) - lunes(t.desde)) / (7 * DIA))) % t.semanas.length;

const UN_DIA = (d: string) => new Date(Date.parse(d) + DIA).toISOString().slice(0, 10);

/**
 * Las horas de una ocupación que tocan un día. Un curso de varios días se reparte por igual entre los de lunes a viernes,
 * o entre todos si solo cae en fin de semana.
 */
export function horasDelDia(o: { desde: string; hasta: string; horas: number }, dia: string): number {
  if (dia < o.desde || dia > o.hasta) return 0;
  let [laborables, todos] = [0, 0];
  for (let d = o.desde; d <= o.hasta && todos < 366; d = UN_DIA(d)) {
    todos++;
    if (deSemana(d) < 5) laborables++;
  }
  if (!laborables) return o.horas / todos;
  return deSemana(dia) < 5 ? o.horas / laborables : 0;
}

/**
 * La jornada de un día. Manda el cambio de ese día; después, su turno; y si no tiene, sus horas a la semana repartidas de
 * lunes a viernes. Un turno de noche cuenta entero en el día en que empieza.
 */
export function jornada(p: Persona, k: Calendario | null, dia: string): Jornada {
  const especial = k?.dias.some((d) => d.desde <= dia && dia <= d.hasta) ? tramosDe(k, dia) : null;
  const cambio = p.cambios.find((c) => c.dia === dia);
  const turno = p.turnos.find((t) => t.desde <= dia && (t.hasta === null || dia <= t.hasta));
  let tramos: Tramo[] = [];
  let horas: number;
  let cerrado = false;
  if (cambio) tramos = cambio.tramos;
  else if (turno) {
    cerrado = turno.festivos === 1 && especial?.length === 0;
    tramos = cerrado ? [] : turno.semanas[semanaDelTurno(turno, dia)]![deSemana(dia)]!;
  }
  const suman = (ts: readonly Tramo[]) => ts.reduce((s, t) => s + duracion(t), 0) / 60;
  if (cambio || turno) horas = suman(tramos);
  else {
    cerrado = especial?.length === 0;
    horas = deSemana(dia) < 5 ? capacidadDiaria(p.horas_semana) : 0;
    if (especial) horas = Math.min(horas, suman(especial));
  }
  const fuera = p.ausencias.some((a) => a.desde <= dia && dia <= a.hasta);
  const otras = fuera ? 0 : (p.ocupaciones ?? []).reduce((s, o) => s + horasDelDia(o, dia), 0);
  const pausa = horas > 0 ? (turno?.pausa_min ?? 0) / 60 : 0;
  return {
    dia,
    tramos,
    horas: redondo(horas),
    otras: redondo(otras),
    libres: fuera ? 0 : redondo(Math.max(0, horas - pausa - otras)),
    motivo: fuera ? 'no_esta' : horas > 0 ? null : cerrado ? 'cerrado' : 'libra',
  };
}

/** Las semanas de un turno, comprobadas. */
export function leerSemanas(v: unknown): Tramo[][][] {
  const semanas = Array.isArray(v) ? (v as unknown[]) : [];
  if (!semanas.length || semanas.length > 12) fail(400, 'Un turno tiene de 1 a 12 semanas');
  const leidas = semanas.map((s, i) => {
    const dias = Array.isArray(s) ? (s as unknown[]) : [];
    if (dias.length !== 7) fail(400, `Semana ${i + 1}: tiene que tener los siete días`);
    return dias.map((d) => leerTramos(d, `Semana ${i + 1}`));
  });
  if (leidas.flat(2).length === 0) fail(400, 'Pon las horas de algún día');
  return leidas;
}
