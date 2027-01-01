import { fail } from '../../../shared/errors.ts';

/** Repartir lo que cuesta una orden entre máquinas o centros de coste, en tantos por ciento. */
export interface Parte {
  activo_id: number | null;
  centro_coste: string | null;
  pct: number;
}
export const MAX_PARTES = 20;

/** Dos decimales como mucho, sin repetir, y que sumen 100 justos. */
export function comprobarPartes(partes: readonly Parte[]): void {
  if (partes.length === 1 || partes.length > MAX_PARTES) fail(400, `Reparte entre 2 y ${MAX_PARTES} partes`);
  const vistas = new Set<string>();
  let suma = 0;
  for (const p of partes) {
    if ((p.activo_id === null) === (p.centro_coste === null)) fail(400, 'Cada parte es de una máquina o de un centro');
    const centesimas = Math.round(p.pct * 100);
    if (centesimas <= 0 || Math.abs(centesimas - p.pct * 100) > 1e-6)
      fail(400, 'Cada parte es un número mayor que 0, con dos decimales como mucho');
    const k = p.activo_id === null ? `c${p.centro_coste}` : `a${p.activo_id}`;
    if (vistas.has(k)) fail(400, 'Hay una parte repetida');
    vistas.add(k);
    suma += centesimas;
  }
  if (partes.length && suma !== 10000) fail(400, `Las partes suman ${suma / 100} %: tienen que sumar 100`);
}

/**
 * Un importe según esos tantos por ciento. Cada parte se redondea hacia abajo al céntimo y los que sobran van a las que
 * más habían perdido, así que siempre suman el importe: 100 € al 33,33, 33,33 y 33,34 % son 33,33, 33,33 y 33,34.
 */
export const segunPartes = (importe: number, pcts: readonly number[]): number[] => segunPesos(importe, pcts, 100);

/** Lo mismo con cualquier peso (horas, piezas, euros…): a cada uno, la parte que su peso es de la suma. */
export function segunPesos(importe: number, pesos: readonly number[], suma = pesos.reduce((s, p) => s + p, 0)) {
  if (!(suma > 0)) return pesos.map(() => 0);
  const total = Math.round(importe * 100);
  const justo = pesos.map((p) => (total * p) / suma);
  const centimos = justo.map((x) => Math.floor(x + 1e-9));
  const orden = justo.map((x, i) => [x - centimos[i]!, i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  let sobran = total - centimos.reduce((s, x) => s + x, 0);
  for (const [, i] of orden) {
    if (sobran-- <= 0) break;
    centimos[i]!++;
  }
  return centimos.map((x) => x / 100);
}
