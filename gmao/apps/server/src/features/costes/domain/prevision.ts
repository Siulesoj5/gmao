/** De dónde sale lo que costará el mantenimiento los próximos años. Reglas sin base de datos. */

export interface Parte {
  mano_obra: number;
  materiales: number;
  externo: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
export const nada = (): Parte => ({ mano_obra: 0, materiales: 0, externo: 0 });
export const suma = (p: Parte): number => p.mano_obra + p.materiales + p.externo;

/** La media de varios años, partida a partida. Sin años, cero. */
export function media(anios: readonly Parte[]): Parte {
  const de = (k: keyof Parte) => (anios.length ? r2(anios.reduce((s, x) => s + x[k], 0) / anios.length) : 0);
  return { mano_obra: de('mano_obra'), materiales: de('materiales'), externo: de('externo') };
}

/** Cuántos años atrás se miran para saber lo que se suele gastar, y cuántos se prevén. */
export const ANIOS = 3;
