/** Con cuánto se acabará el año. Reglas sin base de datos (ADR 0212). */
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Qué parte del año ha pasado, contando hoy entero. */
export function parteDelAnio(hoy: string): number {
  const anio = Number(hoy.slice(0, 4));
  const [inicio, fin] = [Date.UTC(anio, 0, 1), Date.UTC(anio + 1, 0, 1)];
  return (Date.parse(`${hoy}T00:00:00Z`) - inicio + 86_400_000) / (fin - inicio);
}

/**
 * Lo que falta por gastar de lo que no se puede saber de antemano (averías, mejoras y otros gastos). El año entero se
 * calcula con lo que va de este más, por la parte que falta, la media de otros años: en enero manda la media y en
 * diciembre, este año. De ahí se coge la parte que falta y se quita lo ya encargado, que se cuenta aparte.
 *
 * Con 600 € a mitad de año y 1000 € de media: 600 + 0,5 · 1000 = 1100 al año, y quedan 0,5 · 1100 = 550 €.
 *
 * Sin otros años se sigue el ritmo de este, y antes de un mes no se dice nada.
 */
export function faltaDeLoHabitual(x: {
  gastado: number;
  media: number | null;
  parte: number;
  encargado: number;
}): number | null {
  const queda = Math.max(0, 1 - x.parte);
  if (x.media === null && x.parte < 1 / 12) return null;
  const alAnio = x.media === null ? x.gastado / x.parte : x.gastado + queda * x.media;
  return r2(Math.max(0, alAnio * queda - x.encargado));
}
