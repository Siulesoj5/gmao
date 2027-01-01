/**
 * Cuentas de la pantalla de costes: cuánto del año ha pasado, la previsión al cierre, cómo va cada máquina frente a
 * su presupuesto y la propuesta de presupuesto para el año que viene. Los importes los da el servidor (órdenes
 * terminadas en el año: mano de obra, repuestos, otros materiales y servicios externos, UNE-EN 15341:2019, E3).
 */

/** Qué parte del año ha pasado ya, de 0 a 1: 1 para los años pasados y 0 para los que vienen. */
export function fraccionAnio(anio: number, hoy: string): number {
  const actual = Number(hoy.slice(0, 4));
  if (anio < actual) return 1;
  if (anio > actual) return 0;
  const inicio = Date.parse(`${anio}-01-01T12:00:00Z`);
  const fin = Date.parse(`${anio + 1}-01-01T12:00:00Z`);
  return (Date.parse(`${hoy}T12:00:00Z`) - inicio + 86_400_000) / (fin - inicio);
}

/**
 * Qué parte del presupuesto debería llevarse gastada hoy, de 0 a 1, con lo que toca cada mes. Del mes en curso cuenta
 * lo que lleva. Sin presupuesto, como si fuera a partes iguales.
 */
export function fraccionPrevista(porMes: readonly number[], anio: number, hoy: string): number {
  const total = porMes.reduce((s, x) => s + x, 0);
  const lineal = fraccionAnio(anio, hoy);
  if (!total || lineal === 0 || lineal === 1) return lineal;
  const mes = Number(hoy.slice(5, 7));
  const dias = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  const pasados = porMes.slice(0, mes - 1).reduce((s, x) => s + x, 0);
  return (pasados + (porMes[mes - 1]! * Number(hoy.slice(8, 10))) / dias) / total;
}

/** Un reparto en % como lo que se gastó cada mes, con un decimal y sumando 100. Sin gasto, null. */
export function repartoComo(gastado: readonly number[]): number[] | null {
  const limpio = gastado.map((x) => Math.max(0, x));
  const total = limpio.reduce((s, x) => s + x, 0);
  if (!total) return null;
  const decimas = limpio.map((x) => Math.round((x / total) * 1000));
  // Lo que se va al redondear, al mes que más pesa.
  decimas[decimas.indexOf(Math.max(...decimas))]! += 1000 - decimas.reduce((s, x) => s + x, 0);
  return decimas.map((x) => x / 10);
}

/**
 * Lo que se habrá gastado al acabar el año si se sigue al mismo ritmo (lo gastado entre la parte del año que ha
 * pasado). Es una extrapolación lineal: no sabe de paradas grandes previstas. Las cuotas de los contratos no siguen
 * ese ritmo, porque ya se sabe cuántas quedan: se suman las pagadas y las que faltan. Las inversiones tampoco: se hacen
 * una vez. En el primer mes, null: con unos pocos días, un solo gasto daría un disparate.
 */
export const previsionCierre = (
  real: number,
  fraccion: number,
  { pagadas = 0, faltan = 0, inversion = 0 }: { pagadas?: number; faltan?: number; inversion?: number } = {},
): number | null =>
  fraccion >= 1 / 12 ? (real - pagadas - inversion) / fraccion + pagadas + inversion + faltan : null;

export const GRUPOS_PRESUPUESTO = [
  { clave: 'pasa', nombre: 'Se pasan del presupuesto', tono: 'alerta' },
  { clave: 'cerca', nombre: 'Cerca del límite', tono: 'aviso' },
  { clave: 'dentro', nombre: 'Dentro del presupuesto', tono: 'bien' },
  { clave: 'sin', nombre: 'Sin presupuesto', tono: 'gris' },
] as const;
export type GrupoPresupuesto = (typeof GRUPOS_PRESUPUESTO)[number]['clave'];

/**
 * Cómo va una máquina: se pasa si ya ha gastado más que su presupuesto; está cerca del límite si gasta más deprisa
 * que el año (ha consumido más parte del presupuesto que la del año que ha pasado); si no, va dentro.
 */
export function grupoPresupuesto(total: number, presupuesto: number | null, fraccion: number): GrupoPresupuesto {
  if (!presupuesto) return 'sin';
  if (total > presupuesto) return 'pasa';
  return total / presupuesto > fraccion ? 'cerca' : 'dentro';
}

/**
 * Propuesta de presupuesto para una máquina: la media de lo gastado en los años anteriores en los que tuvo gasto,
 * redondeada a la centena. Sin ningún año con gasto, null.
 */
export function propuesta(gastos: readonly number[]): number | null {
  const conGasto = gastos.filter((g) => g > 0);
  if (!conGasto.length) return null;
  return Math.round(conGasto.reduce((s, g) => s + g, 0) / conGasto.length / 100) * 100;
}

/** «4,3 k€» para el eje de una gráfica. */
export const milesCorto = (v: number): string =>
  v >= 1000 ? `${(Math.round(v / 100) / 10).toLocaleString('es-ES')} k€` : `${Math.round(v)} €`;

/** Las sumas acumuladas de una serie: [1, 2, 3] da [1, 3, 6]. */
export function acumular(valores: readonly number[]): number[] {
  let suma = 0;
  return valores.map((v) => Math.round((suma += v) * 100) / 100);
}

/**
 * Un paso redondo para el eje (1, 2, 2,5 o 5 por una potencia de 10) tal que `divisiones` pasos cubran el máximo.
 * Con 14 704 y 4 divisiones: 14 704 / 4 = 3676, que sube a 5000; el eje llega a 20 000.
 */
export function pasoRedondo(maximo: number, divisiones: number): number {
  const bruto = Math.max(1, maximo) / divisiones;
  const potencia = 10 ** Math.floor(Math.log10(bruto));
  return [1, 2, 2.5, 5, 10].map((k) => k * potencia).find((p) => p >= bruto) ?? bruto;
}

/**
 * Coloca las etiquetas del final de las líneas sin que se pisen: las ordena por altura y separa las que quedan a
 * menos de `hueco` píxeles, empujando hacia abajo. Devuelve la altura de cada una en el orden de entrada.
 */
export function separarEtiquetas(alturas: readonly number[], hueco: number): number[] {
  const orden = alturas.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < orden.length; k++) {
    const antes = orden[k - 1]!;
    if (orden[k]!.y - antes.y < hueco) orden[k]!.y = antes.y + hueco;
  }
  const fuera = [...alturas];
  for (const o of orden) fuera[o.i] = o.y;
  return fuera;
}
