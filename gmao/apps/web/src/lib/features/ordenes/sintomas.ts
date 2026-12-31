/** Lo que se nota en una avería: textos y cálculos de las pantallas. */
export const IMPACTOS = {
  seguridad: 'Seguridad',
  ambiente: 'Medio ambiente',
  produccion: 'Producción',
  calidad: 'Calidad',
  servicio: 'Servicio',
  energia: 'Energía',
} as const;
export type Impacto = keyof typeof IMPACTOS;

export const CANALES = { telefono: 'por teléfono', de_palabra: 'de palabra', correo: 'por correo' } as const;
export type Canal = keyof typeof CANALES;

/** Quita el valor si está y lo pone al final si no. */
export const alternar = <T>(lista: readonly T[], x: T): T[] =>
  lista.includes(x) ? lista.filter((y) => y !== x) : [...lista, x];

/** «Ruido raro, vibra mucho»: el título que sale de lo elegido. */
export const tituloDe = (nombres: readonly string[]): string =>
  nombres
    .map((n, i) => (i ? n.charAt(0).toLowerCase() + n.slice(1) : n))
    .join(', ')
    .slice(0, 160);

/** Los avisos abiertos, primero los que comparten más cosas de las que se notan. */
export function porParecido<T extends { sintomas: readonly string[] }>(
  abiertas: readonly T[],
  elegidos: readonly string[],
): (T & { iguales: number })[] {
  return abiertas
    .map((o) => ({ ...o, iguales: o.sintomas.filter((s) => elegidos.includes(s)).length }))
    .sort((a, b) => b.iguales - a.iguales);
}
