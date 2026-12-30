import { errorDe, type PuntoMedido, type Regla } from './decision.ts';

/**
 * Cómo se va desviando un aparato entre calibraciones y si conviene calibrarlo más o menos a menudo.
 *
 * - Deriva (VIM 2012, 4.21): la recta de mínimos cuadrados del error en cada punto, desde el último ajuste.
 * - Intervalo: ILAC-G24:2022 / OIML D 10:2022, apartado 6.2, método 1 («escalera»): se alarga si llega bien y se acorta
 *   si llega mal. Cuánto se cambia no lo dice la guía: el margen, los pasos y pedir dos veces seguidas son nuestros.
 */

export const MARGEN = 0.8;
const [ALARGAR, ACORTAR] = [1.5, 0.5];

export interface Comprobacion {
  id: number;
  tipo: 'calibracion' | 'verificacion' | 'ajuste';
  fecha: string;
  error_maximo: number;
  regla: Regla;
  antes: readonly PuntoMedido[];
  despues: readonly PuntoMedido[];
}
export interface Deriva {
  referencia: number;
  medidas: { fecha: string; error: number }[];
  /** Cuánto cambia el error en un año. Null con menos de tres fechas distintas. */
  por_ano: number | null;
  /** Cuándo pasaría del error permitido si siguiera igual. Null si no va a peor o faltan más de diez años. */
  llega: string | null;
}

const DIA = 864e5;
const dia = (f: string) => Date.parse(`${f}T00:00:00Z`) / DIA;
const enOrden = <T extends { id: number; fecha: string }>(xs: readonly T[]) =>
  xs.toSorted((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id);

/** `actos`: los no anulados. Un ajuste empieza la cuenta otra vez: lo de antes ya no dice cómo va. */
export function derivas(actos: readonly Comprobacion[], maximo: number): Deriva[] {
  let serie = new Map<number, { fecha: string; error: number }[]>();
  const meter = (fecha: string, ps: readonly PuntoMedido[]) => {
    const de = new Map<number, number[]>();
    for (const p of ps) de.set(p.referencia, [...(de.get(p.referencia) ?? []), errorDe(p)]);
    for (const [r, es] of de)
      serie.set(r, [
        ...(serie.get(r) ?? []),
        { fecha, error: Number((es.reduce((a, b) => a + b, 0) / es.length).toPrecision(9)) },
      ]);
  };
  for (const a of enOrden(actos)) {
    if (a.tipo === 'ajuste' || a.despues.length) serie = new Map();
    if (a.tipo !== 'ajuste') meter(a.fecha, a.despues.length ? a.despues : a.antes);
  }
  return [...serie]
    .map(([referencia, medidas]) => ({ referencia, medidas, ...recta(medidas, maximo) }))
    .sort((a, b) => a.referencia - b.referencia);
}

function recta(ms: readonly { fecha: string; error: number }[], maximo: number): Pick<Deriva, 'por_ano' | 'llega'> {
  if (new Set(ms.map((m) => m.fecha)).size < 3) return { por_ano: null, llega: null };
  const x = ms.map((m) => dia(m.fecha));
  const mx = x.reduce((a, b) => a + b, 0) / x.length;
  const my = ms.reduce((a, m) => a + m.error, 0) / ms.length;
  const pendiente =
    ms.reduce((a, m, i) => a + (x[i]! - mx) * (m.error - my), 0) / x.reduce((a, v) => a + (v - mx) ** 2, 0);
  const por_ano = Number((pendiente * 365.25).toPrecision(9));
  const ultimo = x.at(-1)!;
  const ahora = my + pendiente * (ultimo - mx);
  // Una recta casi plana no va a ninguna parte: son solo los decimales.
  if (Math.abs(por_ano) < maximo * 1e-6) return { por_ano: 0, llega: null };
  const faltan = Math.max(0, (Math.sign(pendiente) * maximo - ahora) / pendiente);
  return {
    por_ano,
    llega: faltan > 3653 ? null : new Date((ultimo + Math.floor(faltan + 1e-6)) * DIA).toISOString().slice(0, 10),
  };
}

export interface Sugerencia {
  meses: number;
  motivo: 'llego_mal' | 'deriva' | 'llega_bien';
}

/** Lo peor que llegó, como parte de lo permitido entonces. Con la regla de guarda se suma la incertidumbre. */
function carga(a: Comprobacion): number | null {
  if (!a.antes.length) return null;
  if (a.regla === 'guarda' && a.antes.some((p) => p.incertidumbre === null)) return null;
  const peor = Math.max(...a.antes.map((p) => Math.abs(errorDe(p)) + (a.regla === 'guarda' ? p.incertidumbre! : 0)));
  return Number((peor / a.error_maximo).toPrecision(9));
}

/** Si conviene otro plazo. Es una idea: lo cambia una persona, diciendo por qué. */
export function sugerir(actos: readonly Comprobacion[], cada: number, ds: readonly Deriva[]): Sugerencia | null {
  const cs = enOrden(actos).filter((a) => a.tipo === 'calibracion');
  // La primera dice cómo venía, no cómo aguanta el plazo.
  const cargas = cs.slice(1).map(carga);
  const ultima = cargas.at(-1);
  if (ultima === undefined || ultima === null) return null;
  const acortar = Math.max(1, Math.floor(cada * ACORTAR));
  if (ultima > 1) return acortar < cada ? { meses: acortar, motivo: 'llego_mal' } : null;
  const llega = ds
    .map((d) => d.llega)
    .filter((l) => l !== null)
    .sort()[0];
  const meses = llega === undefined ? null : Math.floor((dia(llega) - dia(cs.at(-1)!.fecha)) / 30.4375);
  if (meses !== null && meses < cada) return { meses: Math.max(1, meses), motivo: 'deriva' };
  const dos = cargas.slice(-2);
  if (dos.length < 2 || dos.some((c) => c === null || c > MARGEN)) return null;
  const mas = Math.min(120, Math.floor(cada * ALARGAR), meses ?? 120);
  return mas > cada ? { meses: mas, motivo: 'llega_bien' } : null;
}
