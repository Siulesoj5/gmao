import { fechaLocal } from '#lib/ui/formato.ts';

/** Utilidades de las gráficas por meses: los meses de un periodo y las marcas de un eje lineal. */

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export interface MesPeriodo {
  clave: string;
  etiqueta: string;
  desde: string;
  hasta: string;
}

/**
 * Los últimos `n` meses naturales, contando el actual, con su primer y último día («AAAA-MM-DD»). El mes actual llega
 * solo hasta hoy.
 */
export function ultimosMeses(n: number, ahora = new Date()): MesPeriodo[] {
  const hoy = fechaLocal(ahora);
  const lista: MesPeriodo[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const ini = new Date(Date.UTC(ahora.getFullYear(), ahora.getMonth() - i, 1));
    const fin = new Date(Date.UTC(ini.getUTCFullYear(), ini.getUTCMonth() + 1, 0));
    const hasta = fin.toISOString().slice(0, 10);
    lista.push({
      clave: ini.toISOString().slice(0, 7),
      etiqueta: MESES[ini.getUTCMonth()]!,
      desde: ini.toISOString().slice(0, 10),
      hasta: hasta < hoy ? hasta : hoy,
    });
  }
  return lista;
}

/** Marcas «redondas» (1, 2, 2,5 o 5 por potencia de 10) para un eje lineal de [min, max], unas `cuantas`. */
export function marcasLineales(min: number, max: number, cuantas = 4): number[] {
  if (max <= min) return [min];
  const bruto = (max - min) / cuantas;
  const p = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= bruto)!;
  const marcas: number[] = [];
  for (let v = Math.ceil(min / paso) * paso; v <= max + paso * 1e-9; v += paso) marcas.push(Number(v.toPrecision(6)));
  return marcas;
}
