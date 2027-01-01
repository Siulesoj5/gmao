/** Cómo son los códigos de un tipo de documento: «MAN-2027-» y las cifras que lleva el número. */
export interface Patron {
  prefijo: string;
  con_anio: boolean;
  cifras: number;
}

export const comienzo = (p: Patron, anio: string): string => (p.con_anio ? `${p.prefijo}${anio}-` : p.prefijo);

/**
 * El siguiente código de la serie: uno más que el mayor que haya. Cuentan también los que un documento tuvo antes,
 * porque pueden seguir escritos en un papel. Los huecos no se rellenan.
 */
export function siguiente(p: Patron, anio: string, usados: readonly string[]): string {
  const base = comienzo(p, anio);
  let mayor = 0;
  for (const c of usados) {
    const resto = c.startsWith(base) ? c.slice(base.length) : '';
    if (/^\d{1,9}$/.test(resto)) mayor = Math.max(mayor, Number(resto));
  }
  return `${base}${String(mayor + 1).padStart(p.cifras, '0')}`;
}
