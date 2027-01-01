/**
 * Unidades de obra: el precio de una unidad de un trabajo es la suma de lo que lleva. De cada recurso, la cantidad por
 * unidad más su merma, por su precio.
 */
export const CLASES = ['mano_obra', 'material', 'servicio', 'equipo', 'otro', 'unidad'] as const;
export type Clase = (typeof CLASES)[number];

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Lo que cuesta un recurso en cada unidad. Null si no se sabe su precio. */
export const importeDe = (r: { cantidad: number; merma: number; precio: number | null }): number | null =>
  r.precio === null ? null : r2(r.cantidad * (1 + r.merma / 100) * r.precio);

/** La suma de sus recursos, ya redondeados, para que el total coincida con lo que se ve. Null si falta alguno. */
export function precioCalculado(
  recursos: readonly { cantidad: number; merma: number; precio: number | null }[],
): number | null {
  const importes = recursos.map(importeDe);
  return importes.length && importes.every((x) => x !== null) ? r2(importes.reduce((s, x) => s + x, 0)) : null;
}

/** ¿Poner estos componentes en la unidad haría que se llevara a sí misma? `lleva` da los componentes de cada una. */
export function haceCiclo(
  unidad: number,
  componentes: readonly number[],
  lleva: ReadonlyMap<number, readonly number[]>,
): boolean {
  const vistas = new Set<number>();
  const porVer = [...componentes];
  while (porVer.length) {
    const x = porVer.pop()!;
    if (x === unidad) return true;
    if (vistas.has(x)) continue;
    vistas.add(x);
    porVer.push(...(lleva.get(x) ?? []));
  }
  return false;
}
