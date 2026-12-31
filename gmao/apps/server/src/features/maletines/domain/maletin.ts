import { sumarMeses } from '../../instrumentos/domain/aptitud.ts';

/** Lo que tiene que llevar un maletín, lo que lleva y lo que le falta. */

interface Cosa {
  repuesto_id: number | null;
  instrumento_id: number | null;
  nombre: string;
  cantidad: number;
}
export interface Dentro extends Cosa {
  /** Último día en que se puede usar, si lo tiene. */
  caduca: string | null;
}

const clave = (x: Pick<Cosa, 'repuesto_id' | 'instrumento_id'>) =>
  x.repuesto_id === null ? `i${x.instrumento_id}` : `r${x.repuesto_id}`;
const redondo = (n: number) => Math.round(n * 1000) / 1000;

/** Cada cosa que tiene que llevar, con lo que lleva en condiciones: lo caducado no cuenta. */
export function repaso<T extends Cosa>(lineas: readonly T[], dentro: readonly Dentro[], hoy: string) {
  return lineas.map((n) => {
    const hay = dentro
      .filter((d) => clave(d) === clave(n) && (d.caduca === null || d.caduca >= hoy))
      .reduce((s, d) => s + d.cantidad, 0);
    return { ...n, hay: redondo(hay), falta: Math.max(0, redondo(n.cantidad - hay)) };
  });
}

/** «Broca de 8 mm (2), Cinta aislante». */
export const enTexto = (xs: readonly { nombre: string; n: number }[]): string =>
  xs.map((x) => (x.n === 1 ? x.nombre : `${x.nombre} (${String(x.n).replace('.', ',')})`)).join(', ');

export const loQueFalta = (r: readonly { nombre: string; falta: number }[]): string =>
  enTexto(r.filter((x) => x.falta > 0).map((x) => ({ nombre: x.nombre, n: x.falta })));

/** El día en que toca volver a contarlo. */
export const tocaRevisar = (ultima: string | null, creado: string, cadaMeses: number): string =>
  sumarMeses((ultima ?? creado).slice(0, 10), cadaMeses);
