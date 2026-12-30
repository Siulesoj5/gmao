import { type Vigencia, periodo } from '../../coberturas/domain/vigencia.ts';
import { sumarMeses } from '../../preventivo/domain/vencimiento.ts';

/** Las cuotas de los contratos como gastos: qué días tocan y cuánto le toca a cada máquina. */

export interface Cuota extends Vigencia {
  cuota: number;
  cuota_cada: 'mes' | 'trimestre' | 'anio' | 'unica';
}

const MESES = { mes: 1, trimestre: 3, anio: 12 } as const;

/** Los días en que se paga la cuota entre dos fechas, ambas incluidas. Solo cuenta el contrato en vigor. */
export function diasDeCuota(c: Cuota, desde: string, hasta: string): string[] {
  if (c.estado !== 'vigente' || !(c.cuota > 0)) return [];
  const dentro = (d: string) => d >= desde && d <= hasta;
  if (c.cuota_cada === 'unica') return dentro(c.desde) ? [c.desde] : [];
  // Con renovación, el final es el del periodo en el que cae `hasta`.
  const { vence } = periodo(c, hasta);
  const fin = vence && vence < hasta ? vence : hasta;
  const dias: string[] = [];
  for (let i = 0; i < 2000; i++) {
    const d = sumarMeses(c.desde, MESES[c.cuota_cada] * i);
    if (d > fin) break;
    if (dentro(d)) dias.push(d);
  }
  return dias;
}

/**
 * Reparte un importe a partes iguales. Los céntimos que sobran van de uno en uno a las primeras, así que las partes
 * siempre suman el importe: 100 € entre 3 son 33,34, 33,33 y 33,33.
 */
export function repartir(importe: number, entre: number): number[] {
  const centimos = Math.round(importe * 100);
  const base = Math.floor(centimos / entre);
  const sobran = centimos - base * entre;
  return Array.from({ length: entre }, (_, i) => (base + (i < sobran ? 1 : 0)) / 100);
}
