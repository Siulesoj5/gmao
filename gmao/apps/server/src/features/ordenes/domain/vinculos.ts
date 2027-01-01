/** Para qué es otra orden de la misma avería. «relacionada» no afirma que sea el mismo fallo. */
export const TIPOS_VINCULO = ['diagnostico', 'contencion', 'reparacion', 'verificacion', 'relacionada'] as const;
export type TipoVinculo = (typeof TIPOS_VINCULO)[number];

/** Cómo empieza el título de la orden que se crea para ayudar en una avería. */
const EMPIEZA: Record<Exclude<TipoVinculo, 'relacionada'>, string> = {
  diagnostico: 'Averiguar qué pasa',
  contencion: 'Arreglo provisional',
  reparacion: 'Reparar',
  verificacion: 'Comprobar',
};

export const tituloPara = (tipo: TipoVinculo, averia: string): string =>
  `${tipo === 'relacionada' ? 'Relacionada' : EMPIEZA[tipo]}: ${averia}`.slice(0, 160);

interface Frena {
  id: number;
  estado: string;
}

/**
 * Por qué no se puede cerrar todavía una avería, o nada si ya se puede. Las órdenes que la frenan tienen que estar
 * cerradas; si alguna se canceló, hay que explicar por qué se cierra sin ella.
 */
export function porQueNoSeCierra(frenan: readonly Frena[], comentario: string): string | null {
  const abierta = frenan.find((x) => x.estado !== 'cerrada' && x.estado !== 'cancelada');
  if (abierta) return `Antes hay que cerrar la orden ${abierta.id}, que es de la misma avería`;
  const cancelada = frenan.find((x) => x.estado === 'cancelada');
  if (cancelada && !comentario)
    return `La orden ${cancelada.id}, que hacía falta, se canceló: explica en el comentario por qué se cierra`;
  return null;
}
