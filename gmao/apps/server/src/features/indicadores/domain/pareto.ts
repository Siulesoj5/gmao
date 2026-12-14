/**
 * Diagrama de Pareto: las causas ordenadas de mayor a menor, con su porcentaje y el porcentaje acumulado. Sirve para
 * ver qué pocas máquinas, componentes o modos de fallo concentran la mayoría de los problemas (principio de Pareto).
 */

export interface Barra {
  clave: string;
  valor: number;
  /** Porcentaje del total, redondeado a una décima. */
  porcentaje: number;
  /** Porcentaje acumulado hasta esta barra, redondeado a una décima. */
  acumulado: number;
}

const decima = (x: number) => Math.round(x * 10) / 10;

export function pareto(filas: readonly { clave: string; valor: number }[]): Barra[] {
  const positivas = filas
    .filter((f) => f.valor > 0)
    .sort((a, b) => b.valor - a.valor || a.clave.localeCompare(b.clave));
  const total = positivas.reduce((s, f) => s + f.valor, 0);
  let suma = 0;
  return positivas.map((f) => {
    suma += f.valor;
    return {
      clave: f.clave,
      valor: f.valor,
      porcentaje: decima((100 * f.valor) / total),
      acumulado: decima((100 * suma) / total),
    };
  });
}
