/**
 * Cuánto importa un repuesto en una máquina (ADR 0207). Es una regla propia, sencilla de explicar; no es la de ninguna
 * norma. Sin base de datos.
 */
export const SI_FALLA = ['para', 'peor', 'sigue'] as const;
export const PLAZOS = ['dias', 'semanas', 'meses'] as const;
export type Nivel = 'alta' | 'media' | 'baja';

export interface Respuestas {
  si_falla: (typeof SI_FALLA)[number];
  /** Si falla, puede hacer daño a alguien. */
  peligro: boolean;
  /** Hay otra pieza o un apaño que vale mientras llega. */
  apano: boolean;
  plazo: (typeof PLAZOS)[number];
  /** La importancia de la máquina. */
  maquina: 'A' | 'B' | 'C';
}

/**
 * Si puede hacer daño a alguien, alta. Si la máquina sigue igual sin él, baja. En lo demás se cuentan tres agravantes
 * (máquina A, sin apaño y que tarde semanas o más): con dos o tres, alta si la máquina se para y media si va peor; con
 * menos, media y baja.
 */
export function nivelDe(r: Respuestas): Nivel {
  if (r.peligro) return 'alta';
  if (r.si_falla === 'sigue') return 'baja';
  const agravan = Number(r.maquina === 'A') + Number(!r.apano) + Number(r.plazo !== 'dias');
  if (r.si_falla === 'para') return agravan >= 2 ? 'alta' : 'media';
  return agravan >= 2 ? 'media' : 'baja';
}

const PESO: Record<Nivel, number> = { baja: 0, media: 1, alta: 2 };
/** La del repuesto es la más alta de las máquinas en las que va. */
export const laMayor = (niveles: readonly Nivel[]): Nivel | null =>
  niveles.reduce<Nivel | null>((m, n) => (m === null || PESO[n] > PESO[m] ? n : m), null);

/** Cada cuántos meses conviene volver a mirarlo. */
export const MESES: Record<Nivel, number> = { alta: 6, media: 12, baja: 24 };

/**
 * Lo que se recomienda: si alguna es alta, marcarlo como crítico y tener siempre lo que lleva la máquina que más lleva
 * de esas. Solo es una recomendación: lo decide una persona.
 */
export function recomendar(vigentes: readonly { nivel: Nivel; cantidad: number }[]) {
  const altas = vigentes.filter((v) => v.nivel === 'alta');
  return { critico: altas.length > 0, stock_critico: Math.max(0, ...altas.map((v) => v.cantidad)) };
}
