/**
 * Reglas de la lista de compra, sin base de datos: en qué cantidad pedir (redondeada al lote en que lo venden) y
 * cuánto margen queda antes de quedarse sin un repuesto. A quién pedir lo decide la pantalla
 * (apps/web/src/lib/features/almacen/compra.ts), que también redondea al lote para enseñar la cantidad.
 */

/**
 * La cantidad redondeada hacia arriba al lote en que se vende (cajas de 10: 13 se convierte en 20). Con lote 1 o sin
 * lote, la cantidad tal cual. Se quita una milésima antes de redondear para que 20 / 10 no suba a 30 por la coma
 * flotante.
 */
export function redondearALote(cantidad: number, lote: number): number {
  if (!(lote > 0) || lote === 1) return cantidad;
  return Math.round(Math.ceil(cantidad / lote - 1e-9) * lote * 1000) / 1000;
}

/**
 * Días que dura lo disponible al ritmo de consumo de los últimos doce meses (cobertura de existencias, «days of
 * supply»: Silver, Pyke y Thomas, «Inventory and Production Management in Supply Chains», 4.ª ed., CRC Press, 2017,
 * cap. 2). Sin consumo, null: no se sabe cuándo se acabará. Sin nada disponible, 0.
 */
export function diasDeCobertura(disponible: number, consumoDiario: number): number | null {
  if (disponible <= 0) return 0;
  if (!(consumoDiario > 0)) return null;
  return Math.floor(disponible / consumoDiario);
}
