/** Reglas del material protegido, sin base de datos (ADR 0211). */
const r4 = (n: number) => Math.round(n * 10_000) / 10_000;

/** De lo que se quiere sacar, cuánto hay que coger de lo protegido. Primero sale lo que está por encima. */
export const tocaProteccion = (sale: number, hay: number, protegida: number): number =>
  r4(Math.min(sale, Math.max(0, protegida - hay + sale)));

/**
 * Cómo se reparte lo que hay de verdad. Lo protegido es un límite, no más material: las tres partes suman lo que hay, y si
 * falta para llegar al límite se dice aparte. Lo reservado se cuenta antes sobre lo que no está protegido.
 */
export function repartir(hay: number, protegida: number, reservado: number) {
  const dentro = Math.min(hay, protegida);
  const fuera = Math.max(0, hay - protegida);
  const comprometido = Math.min(dentro, Math.max(0, reservado - fuera));
  return {
    libre: r4(Math.max(0, fuera - reservado)),
    con_permiso: r4(dentro - comprometido),
    reservado: r4(Math.min(reservado, hay)),
    /** De lo reservado, lo que sale de lo protegido. */
    comprometido: r4(comprometido),
    falta: r4(Math.max(0, protegida - hay)),
  };
}

export interface Autorizacion {
  id: number;
  orden_id: number | null;
  cantidad: number;
  usado: number;
  hasta: string;
  estado: 'pedida' | 'vale' | 'rechazada' | 'retirada';
  decidido_por_id: number | null;
}
export const queda = (a: Pick<Autorizacion, 'cantidad' | 'usado'>): number => r4(Math.max(0, a.cantidad - a.usado));

/** La que vale para esa salida: antes la de esa orden y la que acaba primero. */
export function elegirAutorizacion<A extends Autorizacion>(
  todas: readonly A[],
  x: { toca: number; orden: number | null; persona: number; dosPersonas: boolean; hoy: string },
): A | null {
  return (
    todas
      .filter(
        (a) =>
          a.estado === 'vale' &&
          a.hasta >= x.hoy &&
          (a.orden_id === null || a.orden_id === x.orden) &&
          queda(a) >= x.toca &&
          !(x.dosPersonas && a.decidido_por_id === x.persona),
      )
      .sort(
        (a, b) =>
          Number(a.orden_id === null) - Number(b.orden_id === null) || a.hasta.localeCompare(b.hasta) || a.id - b.id,
      )[0] ?? null
  );
}

/** Los límites de un repuesto que no casan entre sí. Un límite a cero o sin poner no cuenta. */
export function incoherencias(r: {
  stock_minimo: number;
  stock_critico: number;
  stock_maximo: number | null;
  punto_pedido: number | null;
  protegida: number;
}): string[] {
  const { stock_minimo: seguridad, stock_critico: critico, stock_maximo: maximo, punto_pedido: punto, protegida } = r;
  const mayorQueMaximo = ([nombre, n]: readonly [string, number]) =>
    maximo !== null && n > maximo ? [`${nombre} (${n}) es mayor que el máximo (${maximo})`] : [];
  return [
    ...(
      [
        ['El stock de seguridad', seguridad],
        ['El stock crítico', critico],
        ['Lo protegido', protegida],
        ['El punto de pedido', punto ?? 0],
      ] as const
    ).flatMap(mayorQueMaximo),
    ...(punto !== null && punto < seguridad
      ? [`El punto de pedido (${punto}) es menor que el stock de seguridad (${seguridad}): se pediría tarde`]
      : []),
    ...(punto !== null && punto < protegida
      ? [`El punto de pedido (${punto}) es menor que lo protegido (${protegida}): se pediría tarde`]
      : []),
  ];
}
