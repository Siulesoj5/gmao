/**
 * El calendario propio de los campos de fecha (`<input type="date">`): la cuadrícula del mes empezando en lunes, pasar
 * de mes y el mes que se abre. Sin Svelte, para probarlo solo. Fechas en AAAA-MM-DD.
 */

export const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];
export const DIAS_SEMANA = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

const dos = (n: number) => String(n).padStart(2, '0');
const iso = (a: number, m: number, d: number) => `${a}-${dos(m + 1)}-${dos(d)}`;

export interface Dia {
  fecha: string;
  dia: number;
  /** Del mes de antes o del de después. */
  fuera: boolean;
  hoy: boolean;
  elegido: boolean;
  findesemana: boolean;
  /** Antes de `min` o después de `max` del campo. */
  noVale: boolean;
}

/** Las 6 semanas que se ven del mes `m` (0 a 11) del año `a`, empezando en lunes. */
export function cuadricula(a: number, m: number, elegido: string, hoy: string, min = '', max = ''): Dia[] {
  const primero = (new Date(Date.UTC(a, m, 1)).getUTCDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(Date.UTC(a, m, 1 - primero + i));
    const fecha = iso(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    return {
      fecha,
      dia: d.getUTCDate(),
      fuera: d.getUTCMonth() !== m,
      hoy: fecha === hoy,
      elegido: fecha === elegido,
      findesemana: i % 7 > 4,
      noVale: (min !== '' && fecha < min) || (max !== '' && fecha > max),
    };
  });
}

/** Avanza (o retrocede, con `n` negativo) `n` meses. */
export function moverMes(a: number, m: number, n: number): [number, number] {
  const t = a * 12 + m + n;
  return [Math.floor(t / 12), ((t % 12) + 12) % 12];
}

/** El mes que se abre: el de la fecha puesta o, si no hay, el de hoy. */
export function mesDe(valor: string, hoy: string): [number, number] {
  const v = /^\d{4}-\d{2}-\d{2}$/.test(valor) ? valor : hoy;
  return [Number(v.slice(0, 4)), Number(v.slice(5, 7)) - 1];
}

/** Cómo se ve una fecha en su campo: 15/12/2026. Vacío si no hay. */
export function fechaATexto(f: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(f ?? '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/**
 * Lo que se escribe a mano en un campo de fecha, como día/mes/año (con /, - o .; el año con dos o cuatro cifras),
 * pasado a AAAA-MM-DD. `null` si no es una fecha que exista; vacío si no se ha escrito nada.
 */
export function textoAFecha(t: string): string | null {
  const s = t.trim();
  if (!s) return '';
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s);
  if (!m) return null;
  const d = Number(m[1]);
  const mes = Number(m[2]);
  const a = m[3]!.length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const f = new Date(Date.UTC(a, mes - 1, d));
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== mes - 1 || f.getUTCDate() !== d) return null;
  return iso(a, mes - 1, d);
}
