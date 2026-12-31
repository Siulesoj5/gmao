import { diasDeCobertura } from './compra.ts';

/** Análisis del almacén, sin base de datos: clasificación ABC, rotación y lo que conviene mirar. */

export type ClaseAbc = 'A' | 'B' | 'C';

const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Clasificación ABC por valor de consumo (Silver, Pyke y Thomas, «Inventory and Production Management in Supply
 * Chains», 4.ª ed., CRC Press, 2017, cap. 2, «distribution by value»). Se ordena lo gastado en cada artículo de mayor
 * a menor y se va sumando. Es A el que empieza antes de llegar al corte A (80 % de costumbre), B el que empieza antes
 * del corte B (95 %) y C el resto. Así el que más gasta es siempre A, aunque él solo pase del corte.
 *
 * Lo que no se ha gastado no tiene clase.
 */
export function clasificarAbc<T extends { id: number; importe: number }>(
  articulos: readonly T[],
  corteA: number,
  corteB: number,
): (T & { porcentaje: number; acumulado: number; clase: ClaseAbc })[] {
  const conGasto = articulos.filter((a) => a.importe > 0).sort((a, b) => b.importe - a.importe || a.id - b.id);
  const total = conGasto.reduce((s, a) => s + a.importe, 0);
  let suma = 0;
  return conGasto.map((a) => {
    // Una millonésima de margen, por la coma flotante: 80 justo ya no es menor que 80.
    const antes = (suma / total) * 100 + 1e-6;
    suma += a.importe;
    return {
      ...a,
      porcentaje: r2((a.importe / total) * 100),
      acumulado: r2((suma / total) * 100),
      clase: antes < corteA ? 'A' : antes < corteB ? 'B' : 'C',
    };
  });
}

/**
 * Rotación al año: cuántas veces se renuevan las existencias. Lo gastado, pasado a un año, entre la media de lo que
 * había al empezar y al acabar (misma obra, cap. 2, «inventory turnover»). Sin existencias de media, null.
 */
export function rotacionAnual(gastado: number, alEmpezar: number, ahora: number, dias: number): number | null {
  const media = (Math.max(0, alEmpezar) + Math.max(0, ahora)) / 2;
  return media > 0 && dias > 0 ? r2((Math.max(0, gastado) * 365) / dias / media) : null;
}

/** Con más de esto en la estantería, al ritmo de ahora, sobra. Solo si no se ha puesto un máximo. */
const DIAS_DE_MAS = 730;

export type Aviso = 'parado' | 'de_mas' | 'no_llega' | 'caduca';

/**
 * Qué conviene mirar de un artículo:
 * - parado: hay, y no se ha gastado nada en todo el periodo. No lo son los que entraron después de empezar ni los
 *   críticos, que se guardan para no usarlos.
 * - de_mas: hay más del máximo o, si no tiene, para más de dos años.
 * - no_llega: al ritmo de ahora se acaba antes de que llegue un pedido, y no hay ninguno en camino.
 * - caduca: hay algo que caduca pronto o ya ha caducado.
 */
export function avisosDe(r: {
  existencias: number;
  gastado: number;
  dias: number;
  critico: boolean;
  /** Ya estaba en el almacén al empezar el periodo. */
  estaba: boolean;
  maximo: number | null;
  plazo_dias: number | null;
  en_camino: boolean;
  caduca: boolean;
}): { cobertura_dias: number | null; avisos: Aviso[] } {
  const cobertura_dias = diasDeCobertura(r.existencias, r.gastado / r.dias);
  const avisos: Aviso[] = [];
  if (r.existencias > 0 && r.gastado <= 0 && r.estaba && !r.critico) avisos.push('parado');
  if (r.maximo !== null ? r.existencias > r.maximo : (cobertura_dias ?? 0) > DIAS_DE_MAS) avisos.push('de_mas');
  if (r.gastado > 0 && !r.en_camino && r.plazo_dias !== null && cobertura_dias! < r.plazo_dias) avisos.push('no_llega');
  if (r.caduca) avisos.push('caduca');
  return { cobertura_dias, avisos };
}
