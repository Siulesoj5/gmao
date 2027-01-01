import { fail } from '../../../shared/errors.ts';

/** Un contador de la máquina: lleva en total lo que marca más un desfase. */
export interface Contador {
  valor: number;
  desfase: number;
}
const redondear = (n: number) => Math.round(n * 100) / 100;
export const loQueMarca = (c: Contador): number => redondear(c.valor - c.desfase);

/**
 * Apuntar lo que marca. Un contador no va hacia atrás: si marca menos es que le han puesto otro o ha vuelto a cero, y hay
 * que decirlo (`cambio`). Entonces lo que llevaba en total sigue, y lo nuevo cuenta desde lo que marca ahora.
 */
export function apuntarMarca(c: Contador, marca: number, cambio: boolean): Contador {
  const ahora = loQueMarca(c);
  if (cambio) return { valor: c.valor, desfase: redondear(c.valor - marca) };
  if (marca < ahora)
    fail(
      400,
      `Marca menos que la última vez (${ahora.toLocaleString('es-ES')}): si le han puesto otro o ha vuelto a cero, dilo`,
    );
  return { valor: redondear(marca + c.desfase), desfase: c.desfase };
}

/** Cuánto suma al día, entre la primera lectura y la última. Null si no hay dos días distintos. */
export function ritmo(lecturas: readonly { fecha: string; valor: number }[]): number | null {
  const orden = lecturas.toSorted((a, b) => a.fecha.localeCompare(b.fecha) || a.valor - b.valor);
  const [a, b] = [orden[0], orden.at(-1)];
  if (!a || !b) return null;
  const dias = Math.round((Date.parse(b.fecha) - Date.parse(a.fecha)) / 86_400_000);
  return dias > 0 ? (b.valor - a.valor) / dias : null;
}
