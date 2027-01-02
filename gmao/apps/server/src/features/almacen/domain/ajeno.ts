/** Reglas para usar lo que es de otra empresa, sin base de datos (ADR 0209). */
export interface Permiso {
  id: number;
  repuesto_id: number | null;
  activo_id: number | null;
  /** NULL: sin tope. */
  cantidad: number | null;
  usado: number;
  desde: string;
  hasta: string | null;
  retirado: string | null;
}

const r4 = (n: number) => Math.round(n * 10_000) / 10_000;
export const queda = (p: Permiso): number | null =>
  p.cantidad === null ? null : Math.max(0, r4(p.cantidad - p.usado));
export const vigente = (p: Permiso, hoy: string): boolean =>
  p.retirado === null && p.desde <= hoy && (p.hasta === null || p.hasta >= hoy);

/** Los que valen hoy para ese repuesto. Uno para una máquina solo vale si sale para ella. */
export const sirven = <P extends Permiso>(
  permisos: readonly P[],
  repuesto: number,
  activo: number | null,
  hoy: string,
) =>
  permisos.filter(
    (p) =>
      vigente(p, hoy) &&
      (p.repuesto_id === null || p.repuesto_id === repuesto) &&
      (p.activo_id === null || p.activo_id === activo),
  );

/**
 * Con cuál sale: uno en el que quepa todo. Antes el de esa máquina, el de ese repuesto y el que acaba primero, para
 * dejar los más abiertos para el final.
 */
export function elegir<P extends Permiso>(
  permisos: readonly P[],
  x: { repuesto: number; activo: number | null; cantidad: number; hoy: string },
): P | null {
  const caben = sirven(permisos, x.repuesto, x.activo, x.hoy).filter((p) => (queda(p) ?? Infinity) >= x.cantidad);
  const peso = (p: P) => Number(p.activo_id === null) * 2 + Number(p.repuesto_id === null);
  return (
    caben.sort((a, b) => peso(a) - peso(b) || (a.hasta ?? '9').localeCompare(b.hasta ?? '9') || a.id - b.id)[0] ?? null
  );
}

/** Lo más que se puede sacar de una vez; `null` si no hay tope. */
export function loQueDejan(permisos: readonly Permiso[]): number | null {
  const quedan = permisos.map(queda);
  return quedan.includes(null) ? null : Math.max(0, ...(quedan as number[]));
}
