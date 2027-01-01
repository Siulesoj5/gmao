/** Cuándo llega lo que le falta a una orden. Sin base de datos. */

export interface Hueco {
  orden_id: number;
  repuesto_id: number;
  /** Lo que falta para tener lo reservado. */
  falta: number;
}
export interface EnCamino {
  repuesto_id: number;
  /** Null: pedido, pero sin saber cuándo llega. */
  dia: string | null;
  cantidad: number;
}

/**
 * El día en que una orden lo tendrá todo, contando los pedidos del que antes llega al que más tarda. Null si con lo pedido
 * no basta o no se sabe cuándo llega: no se inventa una fecha. Si otra orden espera lo mismo, puede tardar más.
 */
export function cuandoLlega(huecos: readonly Hueco[], pedidos: readonly EnCamino[]): Map<number, string | null> {
  const r = new Map<number, string | null>();
  for (const h of huecos) {
    let queda = h.falta;
    let dia: string | null = null;
    const suyos = pedidos
      .flatMap((p) => (p.repuesto_id === h.repuesto_id && p.dia !== null ? [{ ...p, dia: p.dia }] : []))
      .sort((a, b) => a.dia.localeCompare(b.dia));
    for (const p of suyos) {
      queda -= p.cantidad;
      if (queda > 1e-9) continue;
      dia = p.dia;
      break;
    }
    const antes = r.get(h.orden_id);
    r.set(h.orden_id, antes === undefined ? dia : antes === null || dia === null ? null : antes > dia ? antes : dia);
  }
  return r;
}
