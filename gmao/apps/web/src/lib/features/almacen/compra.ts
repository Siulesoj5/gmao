/**
 * Reglas de la lista de compra en la pantalla: a quién pedir cada repuesto cuando se le puede comprar a varios
 * proveedores, la cantidad redondeada al lote (la misma regla que aplica el servidor al preparar el pedido, en
 * apps/server/src/features/almacen/domain/compra.ts) y lo que falta para el pedido mínimo.
 */

/** Un proveedor (con su marca y su referencia) al que se le puede comprar el repuesto. */
export interface OpcionCompra {
  id: number;
  proveedor_id: number;
  /** El precio pactado o de tarifa; null si no se sabe. */
  precio: number | null;
  /** Días que tarda; null si no se sabe. */
  plazo_dias: number | null;
  lote: number;
  habitual: boolean;
}

export const CRITERIOS_COMPRA = ['habitual', 'barato', 'rapido'] as const;
export type CriterioCompra = (typeof CRITERIOS_COMPRA)[number];

/**
 * La opción que se propone según el criterio. Sin precio cuenta el precio medio del repuesto (`precioMedio`), y sin
 * plazo, que tarda lo que más. Los empates se deshacen a favor del habitual y, después, del más barato.
 * - habitual: el habitual; si no hay ninguno marcado, el más barato.
 * - barato: el de menor precio.
 * - rapido: el de menor plazo.
 */
export function elegirOpcion<T extends OpcionCompra>(
  opciones: readonly T[],
  criterio: CriterioCompra,
  precioMedio: number,
): T | null {
  if (!opciones.length) return null;
  const precio = (o: T) => o.precio ?? precioMedio;
  const plazo = (o: T) => o.plazo_dias ?? Infinity;
  const desempate = (a: T, b: T) => Number(b.habitual) - Number(a.habitual) || precio(a) - precio(b);
  const orden = [...opciones].sort((a, b) => {
    if (criterio === 'habitual') return Number(b.habitual) - Number(a.habitual) || precio(a) - precio(b);
    if (criterio === 'barato') return precio(a) - precio(b) || desempate(a, b);
    return plazo(a) - plazo(b) || desempate(a, b);
  });
  return orden[0]!;
}

/**
 * La cantidad redondeada hacia arriba al lote en que se vende (cajas de 10: 13 se convierte en 20). Con lote 1 o sin
 * lote, la cantidad tal cual. Se quita una milésima antes de redondear para que 20 / 10 no suba a 30 por la coma
 * flotante.
 */
export function redondearALote(cantidad: number, lote: number): number {
  if (!(lote > 0) || lote === 1) return cantidad;
  return Math.round(Math.ceil(cantidad / lote - 1e-9) * lote * 1000) / 1000;
}

/** Lo que falta para llegar al pedido mínimo del proveedor (0 si no tiene o ya se llega). */
export function faltaParaMinimo(importe: number, minimo: number | null): number {
  if (!minimo || importe >= minimo) return 0;
  return Math.round((minimo - importe) * 100) / 100;
}

export type TonoUrgencia = 'alerta' | 'aviso' | 'gris';

/**
 * Lo urgente que es pedir, en palabras (no solo con color): sin nada disponible; por debajo del stock crítico o del
 * de seguridad; cuántos días quedan al consumo del último año (aviso si son dos semanas o menos); o sin consumo
 * reciente. `orden` sirve para ordenar la lista de lo más urgente a lo menos.
 */
export function urgencia(l: { disponible: number; nivel: string; dias_cobertura: number | null }): {
  texto: string;
  tono: TonoUrgencia;
  orden: number;
} {
  if (l.disponible <= 0) return { texto: 'Sin existencias', tono: 'alerta', orden: -3 };
  if (l.nivel === 'critico') return { texto: 'Bajo el stock crítico', tono: 'alerta', orden: -2 };
  if (l.nivel === 'seguridad') return { texto: 'Bajo el stock de seguridad', tono: 'aviso', orden: -1 };
  const d = l.dias_cobertura;
  if (d === null) return { texto: 'Sin consumo reciente', tono: 'gris', orden: 100_000 };
  const texto = d === 1 ? 'Se acaba en ~1 día' : `Se acaba en ~${d} días`;
  return { texto, tono: d <= 14 ? 'aviso' : 'gris', orden: d };
}

const plural = (p: string) =>
  /[aeiouáéó]$/i.test(p)
    ? `${p}s`
    : /ón$/i.test(p)
      ? `${p.slice(0, -2)}ones`
      : /z$/i.test(p)
        ? `${p.slice(0, -1)}ces`
        : `${p}es`;

/** «caja de 10», o null si se vende suelto. */
export const comoSeVende = (envase: string, trae: number | null): string | null =>
  envase && trae ? `${envase} de ${trae.toLocaleString('es-ES')}` : null;

/** Una cantidad en envases: 30 son «3 cajas de 10», y 13, «1 caja de 10 y 3 sueltos». Null si se vende suelto. */
export function enEnvases(cantidad: number, envase: string, trae: number | null): string | null {
  if (!envase || !trae || !(cantidad > 0)) return null;
  const n = Math.floor(cantidad / trae + 1e-9);
  const sobran = Math.round((cantidad - n * trae) * 1000) / 1000;
  const de = trae.toLocaleString('es-ES');
  const sueltos = `${sobran.toLocaleString('es-ES')} ${sobran === 1 ? 'suelto' : 'sueltos'}`;
  if (!n) return `${sueltos}, menos de lo que trae cada ${envase} (${de})`;
  return `${n} ${n === 1 ? envase : plural(envase)} de ${de}${sobran ? ` y ${sueltos}` : ''}`;
}
