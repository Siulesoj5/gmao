import { fail } from '../../../shared/errors.ts';
import { isoDate, text } from '../../../shared/http.ts';

/**
 * El horario del taller y cuánto es «8 horas» contando solo ese horario. Las horas que se escriben son las del reloj de la
 * pared; los momentos se guardan en UTC, como todo lo demás.
 */

export const ZONAS = ['Europe/Madrid', 'Atlantic/Canary'] as const;

/** De una hora a otra. Si `a` no es posterior a `de`, acaba al día siguiente: un turno de noche. */
export interface Tramo {
  de: string;
  a: string;
}

/** Días que no siguen la semana. Sin tramos, está cerrado. */
export interface DiaEspecial {
  desde: string;
  hasta: string;
  nombre: string;
  tramos: Tramo[];
}

export interface Calendario {
  zona: (typeof ZONAS)[number];
  /** De lunes a domingo. */
  semana: Tramo[][];
  dias: DiaEspecial[];
}

const DIA = 86_400_000;
const MINUTO = 60_000;
/** Con un horario muy corto, un plazo largo no acabaría nunca: se deja de mirar a los diez años. */
const TOPE_DIAS = 3660;

const minutos = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3));
/** Los minutos de un tramo. */
export const duracion = (t: Tramo) => minutos(t.a) - minutos(t.de) + (minutos(t.a) <= minutos(t.de) ? 1440 : 0);
const iso = (ms: number) => new Date(ms).toISOString();

/** Lo que va adelantado el reloj de la zona en ese momento, en milisegundos. */
function desfase(f: Intl.DateTimeFormat, ms: number): number {
  const p = Object.fromEntries(f.formatToParts(ms).map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year!, p.month! - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
}

const reloj = (zona: string) =>
  new Intl.DateTimeFormat('en-US', {
    ...{ timeZone: zona, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric' },
    ...{ hour: 'numeric', minute: 'numeric', second: 'numeric' },
  });

/** Los tramos de un día (`YYYY-MM-DD`). Si dos días especiales se pisan, vale el más corto: es el más concreto. */
export function tramosDe(c: Calendario, dia: string): Tramo[] {
  const largo = (d: DiaEspecial) => Date.parse(d.hasta) - Date.parse(d.desde);
  const especial = c.dias.filter((d) => d.desde <= dia && dia <= d.hasta).sort((a, b) => largo(a) - largo(b))[0];
  return especial ? especial.tramos : c.semana[(new Date(dia).getUTCDay() + 6) % 7]!;
}

/** Cuándo se cumplen `cuantos` minutos de horario del taller desde `desde` (`YYYY-MM-DD HH:MM:SS`, UTC). */
export function sumarHorario(c: Calendario, desde: string, cuantos: number): string {
  const f = reloj(c.zona);
  // El desfase se mira dos veces: la primera estimación puede caer al otro lado de un cambio de hora.
  const aUtc = (local: number) => local - desfase(f, local - desfase(f, local));
  let cursor = Date.parse(`${desde.replace(' ', 'T')}Z`);
  let quedan = cuantos * MINUTO;
  // Se empieza por el día de antes, por si su turno de noche sigue abierto.
  const primero = Math.floor((cursor + desfase(f, cursor)) / DIA) * DIA - DIA;
  for (let dia = primero; dia < primero + TOPE_DIAS * DIA; dia += DIA) {
    for (const t of tramosDe(c, iso(dia).slice(0, 10))) {
      const ini = Math.max(cursor, aUtc(dia + minutos(t.de) * MINUTO));
      const fin = aUtc(dia + (minutos(t.de) + duracion(t)) * MINUTO);
      if (fin <= ini) continue;
      if (fin - ini >= quedan) return sello(ini + quedan);
      quedan -= fin - ini;
      cursor = fin;
    }
  }
  return sello(cursor);
}

/** El momento en que acaba un día (`YYYY-MM-DD`) con el reloj de la zona, en UTC: `YYYY-MM-DD HH:MM:SS`. */
export function finDelDia(zona: string, dia: string): string {
  const f = reloj(zona);
  const local = Date.parse(dia) + DIA;
  return sello(local - desfase(f, local - desfase(f, local)) - 1000);
}

/** Los minutos de horario del taller que hay entre dos momentos (`YYYY-MM-DD HH:MM:SS`, UTC). */
export function minutosDeHorario(c: Calendario, desde: string, hasta: string): number {
  const f = reloj(c.zona);
  const aUtc = (local: number) => local - desfase(f, local - desfase(f, local));
  const [ini, fin] = [desde, hasta].map((x) => Date.parse(`${x.replace(' ', 'T')}Z`)) as [number, number];
  let total = 0;
  const primero = Math.floor((ini + desfase(f, ini)) / DIA) * DIA - DIA;
  for (let dia = primero; dia < fin + DIA && dia < primero + TOPE_DIAS * DIA; dia += DIA)
    for (const t of tramosDe(c, iso(dia).slice(0, 10)))
      total += Math.max(
        0,
        Math.min(fin, aUtc(dia + (minutos(t.de) + duracion(t)) * MINUTO)) -
          Math.max(ini, aUtc(dia + minutos(t.de) * MINUTO)),
      );
  return Math.round(total / MINUTO);
}

const sello = (ms: number) => iso(ms).slice(0, 19).replace('T', ' ');

export function leerTramos(v: unknown, donde: string): Tramo[] {
  const lista = (Array.isArray(v) ? v : []) as Record<string, unknown>[];
  if (lista.length > 4) fail(400, `${donde}: como mucho cuatro tramos al día`);
  const tramos = lista
    .map((t) => ({ de: String(t.de), a: String(t.a) }))
    .sort((x, y) => (x.de < y.de ? -1 : x.de > y.de ? 1 : 0));
  if (tramos.some((t) => ![t.de, t.a].every((h) => /^([01]\d|2[0-3]):[0-5]\d$/.test(h))))
    fail(400, `${donde}: escribe las horas de apertura y de cierre`);
  if (tramos.some((t, i) => i > 0 && minutos(tramos[i - 1]!.de) + duracion(tramos[i - 1]!) > minutos(t.de)))
    fail(400, `${donde}: hay dos tramos que se pisan`);
  return tramos;
}

const NOMBRES = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

/** Comprueba un horario completo. */
export function leerCalendario(b: { zona?: unknown; semana?: unknown; dias?: unknown }): Calendario {
  const zona = ZONAS.find((z) => z === b.zona) ?? fail(400, 'Elige la hora de la península o la de Canarias');
  const filas = Array.isArray(b.semana) ? (b.semana as unknown[]) : [];
  if (filas.length !== 7) fail(400, 'El horario tiene que tener los siete días');
  const semana = filas.map((f, i) => leerTramos(f, NOMBRES[i]!));
  if (semana.every((t) => t.length === 0)) fail(400, 'Pon el horario de algún día');
  const especiales = (Array.isArray(b.dias) ? b.dias : []) as Record<string, unknown>[];
  if (especiales.length > 300) fail(400, 'Son demasiados días especiales: como mucho 300');
  const dias = especiales.map((d) => {
    const nombre = text(d.nombre, 'el nombre del día especial', 80);
    const dia = (v: unknown) => isoDate(v) ?? fail(400, `${nombre}: pon el día`);
    const desde = dia(d.desde);
    const hasta = d.hasta ? dia(d.hasta) : desde;
    if (hasta < desde) fail(400, `${nombre}: acaba antes de empezar`);
    return { desde, hasta, nombre, tramos: leerTramos(d.tramos, nombre) };
  });
  return { zona, semana, dias: dias.sort((x, y) => x.desde.localeCompare(y.desde)) };
}
