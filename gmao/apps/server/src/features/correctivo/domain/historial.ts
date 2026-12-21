import { diasEntre } from '../../proveedores/domain/estadisticas.ts';

/**
 * Reglas del historial de averías (mantenimiento correctivo), sin base de datos.
 *
 * - Tiempo entre fallos (TBF, «time between failures»): horas de funcionamiento de la máquina entre una avería y la
 *   anterior de la misma máquina o, si se mira un solo elemento, la anterior de ese elemento en esa máquina. Es el dato con el que se calcula el MTBF de la UNE-EN 15341:2019+A1:2022
 *   y el que necesitan los modelos de fiabilidad.
 * - Avería repetitiva: el mismo elemento de la misma máquina vuelve a fallar antes de `DIAS_REPETITIVA` días. No es
 *   un término de la norma sino un criterio de gestión habitual para buscar reparaciones mal hechas o causas raíz
 *   sin resolver; el plazo es un ajuste del taller.
 */
export const DIAS_REPETITIVA = 90;

export function tiempoEntreFallos(horasUso: number | null, horasAnterior: number | null): number | null {
  if (horasUso === null || horasAnterior === null) return null;
  return Math.round(Math.max(0, horasUso - horasAnterior) * 10) / 10;
}

export function esRepetitiva(
  elementoId: number | null,
  fecha: string,
  anteriorMismoElemento: string | null,
  dias = DIAS_REPETITIVA,
): boolean {
  return elementoId !== null && anteriorMismoElemento !== null && diasEntre(anteriorMismoElemento, fecha) <= dias;
}

/** Horas entre dos sellos `AAAA-MM-DD hh:mm:ss` (UTC). */
export const horasEntre = (desde: string, hasta: string): number =>
  (Date.parse(`${hasta.replace(' ', 'T')}Z`) - Date.parse(`${desde.replace(' ', 'T')}Z`)) / 3_600_000;

/** Media de los valores que no son null, redondeada a `d` decimales; null si no hay ninguno. */
export function media(valores: readonly (number | null)[], d = 1): number | null {
  const v = valores.filter((x): x is number => x !== null);
  return v.length ? Math.round((v.reduce((s, x) => s + x, 0) / v.length) * 10 ** d) / 10 ** d : null;
}
