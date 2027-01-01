/** Comparar lo que ofrecen varios proveedores por lo mismo. Sin base de datos. */

const centimos = (x: number) => Math.round(x * 100) / 100;

export interface OfertaComparable {
  id: number;
  portes: number;
  valida_hasta: string | null;
  lineas: readonly {
    id: number;
    solicitud_linea_id: number;
    cantidad: number;
    precio: number;
    diferencia: string;
  }[];
}

export const caducada = (o: { valida_hasta: string | null }, hoy: string): boolean =>
  o.valida_hasta !== null && o.valida_hasta < hoy;

/**
 * Cuánto costaría comprárselo todo a uno: cada cosa a su precio, hasta lo que hace falta, y los portes. Si deja algo sin
 * ofrecer, el total sale más bajo de lo que toca: por eso se dice cuántas cosas faltan y no se compara sin más.
 */
export function totalDe(
  o: OfertaComparable,
  hacenFalta: readonly { id: number; cantidad: number }[],
): { total: number; faltan: number; distintas: number } {
  let material = 0;
  let faltan = 0;
  for (const h of hacenFalta) {
    const l = o.lineas.find((x) => x.solicitud_linea_id === h.id);
    if (!l || l.cantidad < h.cantidad - 0.0001) faltan++;
    if (l) material += Math.min(l.cantidad, h.cantidad) * l.precio;
  }
  return {
    total: centimos(material + o.portes),
    faltan,
    distintas: o.lineas.filter((l) => l.diferencia !== '').length,
  };
}

/**
 * Elegir pide explicarlo cuando no se ve por qué: de algo solo hay una oferta, hay otra más barata, no es justo lo que
 * se pidió o los portes cuentan. Las caducadas no sirven para comparar.
 */
export function pideMotivo(elegidas: readonly number[], ofertas: readonly OfertaComparable[], hoy: string): boolean {
  const vivas = ofertas.filter((o) => !caducada(o, hoy));
  const todas = vivas.flatMap((o) => o.lineas.map((l) => ({ ...l, portes: o.portes })));
  return elegidas.some((id) => {
    const x = todas.find((l) => l.id === id);
    if (!x) return true;
    const mismas = todas.filter((l) => l.solicitud_linea_id === x.solicitud_linea_id);
    return mismas.length < 2 || x.diferencia !== '' || x.portes > 0 || mismas.some((l) => l.precio < x.precio);
  });
}

/** Lo que cuesta lo elegido, con los portes de cada oferta una sola vez. */
export const costeElegido = (
  elegidas: readonly { oferta_id: number; cantidad: number; precio: number; portes: number }[],
): number => {
  const portes = new Map(elegidas.map((l) => [l.oferta_id, l.portes]));
  return centimos(
    elegidas.reduce((n, l) => n + l.cantidad * l.precio, 0) + [...portes.values()].reduce((a, b) => a + b, 0),
  );
};
