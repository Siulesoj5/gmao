/**
 * Cuentas de la pantalla de indicadores: el periodo elegido y el anterior, los meses que caben en él, los objetivos
 * del taller y la línea pequeña de tendencia de cada indicador.
 */
import { sumarDias } from '#lib/ui/formato.ts';
import type { MesPeriodo } from './serie.ts';

/**
 * Los objetivos de la organización, por el código del indicador. No salen de ninguna norma (la UNE-EN 15341 define los
 * indicadores, no sus valores): los pone cada una, y puede no haberlos.
 */
export type Objetivos = Partial<Record<string, number>>;
export const objetivosDe = (lista: readonly { indicador: string; meta: number; hasta?: number | null }[]): Objetivos =>
  // Los que van entre dos valores no caben en una sola línea: se ven en el catálogo.
  Object.fromEntries(lista.filter((o) => o.hasta == null).map((o) => [o.indicador, o.meta]));

export const PERIODOS = {
  '12m': 'Últimos 12 meses',
  anio: 'Este año',
  '3m': 'Últimos 3 meses',
  otro: 'Otras fechas',
} as const;
export type Periodo = keyof typeof PERIODOS;

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** Primer día del mes que está `n` meses antes que el de la fecha («AAAA-MM-01»). */
function inicioMes(f: string, n = 0): string {
  const d = new Date(Date.UTC(Number(f.slice(0, 4)), Number(f.slice(5, 7)) - 1 - n, 1));
  return d.toISOString().slice(0, 10);
}

/** Desde y hasta del periodo: los 12 o 3 últimos meses cuentan el actual entero hasta hoy. */
export function rangoPeriodo(p: Exclude<Periodo, 'otro'>, hoy: string): { desde: string; hasta: string } {
  if (p === 'anio') return { desde: `${hoy.slice(0, 4)}-01-01`, hasta: hoy };
  return { desde: inicioMes(hoy, p === '12m' ? 11 : 2), hasta: hoy };
}

/** El periodo de la misma duración justo antes (acaba el día anterior al «desde»). */
export function periodoAnterior(r: { desde: string; hasta: string }): { desde: string; hasta: string } {
  const dias = Math.round((Date.parse(r.hasta) - Date.parse(r.desde)) / 86_400_000);
  const hasta = sumarDias(r.desde, -1);
  return { desde: sumarDias(hasta, -dias), hasta };
}

/** Los meses naturales que toca el periodo, recortados a él; como mucho los 24 últimos. */
export function mesesEntre(desde: string, hasta: string): MesPeriodo[] {
  const lista: MesPeriodo[] = [];
  for (let ini = inicioMes(desde); ini <= hasta; ini = inicioMes(sumarDias(ini, 40))) {
    const fin = sumarDias(inicioMes(sumarDias(ini, 40)), -1);
    lista.push({
      clave: ini.slice(0, 7),
      etiqueta: MESES[Number(ini.slice(5, 7)) - 1]!,
      desde: ini < desde ? desde : ini,
      hasta: fin > hasta ? hasta : fin,
    });
  }
  return lista.slice(-24);
}

/**
 * La línea de tendencia de un indicador en un recuadro de `ancho` × `alto`: un punto por mes repartidos a lo ancho,
 * del mínimo (abajo) al máximo (arriba). Los meses sin dato se saltan. Si todos valen lo mismo, la línea va por el
 * medio.
 */
export function chispa(valores: readonly (number | null)[], ancho: number, alto: number): string {
  const con = valores.map((v, i) => ({ v, i })).filter((p): p is { v: number; i: number } => p.v !== null);
  if (con.length < 2) return '';
  const min = Math.min(...con.map((p) => p.v));
  const max = Math.max(...con.map((p) => p.v));
  const paso = ancho / Math.max(valores.length - 1, 1);
  const y = (v: number) => (max === min ? alto / 2 : alto - ((v - min) / (max - min)) * alto);
  return con.map((p, k) => `${k ? 'L' : 'M'}${Number((p.i * paso).toFixed(1))},${Number(y(p.v).toFixed(1))}`).join('');
}

/** ¿Cumple el objetivo? Los que mejoran al subir (disponibilidad, preventivo) piden llegar; el MTTR, no pasarse. */
export function cumple(valor: number | null, objetivo: number | undefined, mejorSiSube: boolean): boolean | null {
  if (valor === null || objetivo === undefined) return null;
  return mejorSiSube ? valor >= objetivo : valor <= objetivo;
}
