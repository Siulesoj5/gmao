import { caducaPronto } from '../../proveedores/domain/homologacion.ts';

/**
 * Lo que caduca (habilitaciones del personal, homologaciones de proveedores, calibraciones de instrumentos):
 * caducado si la fecha ya ha pasado, «pronto» si caduca dentro del aviso. Reglas sin base de datos.
 */
export type EstadoCaducidad = 'caducada' | 'pronto';

export function estadoCaducidad(fecha: string | null, hoy: string, dias: number): EstadoCaducidad | null {
  if (fecha === null) return null;
  if (fecha < hoy) return 'caducada';
  return caducaPronto(fecha, hoy, dias) ? 'pronto' : null;
}

/** Fecha límite de la consulta: hoy más los días de aviso (AAAA-MM-DD). */
export const limiteAviso = (hoy: string, dias: number): string =>
  new Date(Date.parse(`${hoy}T00:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);
