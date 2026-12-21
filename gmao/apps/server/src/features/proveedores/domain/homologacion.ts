/**
 * Homologación de proveedores: un proveedor aprobado para trabajar para la organización, con una fecha de caducidad
 * opcional (la evaluación de proveedores se repite cada cierto tiempo, ISO 9001:2015, apartado 8.4.1).
 * Reglas sin base de datos.
 */
export interface Homologacion {
  homologado: 0 | 1 | boolean;
  homologado_hasta: string | null;
}

/** Está homologado y, si tiene caducidad, `hoy` (AAAA-MM-DD) no ha pasado de ella. */
export const homologacionVigente = (p: Homologacion, hoy: string): boolean =>
  Boolean(p.homologado) && (p.homologado_hasta === null || p.homologado_hasta >= hoy);

/** Caduca en `dias` días o menos (pero todavía no ha caducado). */
export function caducaPronto(fecha: string | null, hoy: string, dias: number): boolean {
  if (fecha === null || fecha < hoy) return false;
  const limite = new Date(Date.parse(`${hoy}T00:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);
  return fecha <= limite;
}
