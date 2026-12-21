/**
 * Comparar nombres de las tablas maestras como los compararía una persona: sin tildes, sin mayúsculas, sin signos y
 * sin espacios de más. «Nave 1», «nave  1», «NAVE-1» y «Nave 1.» son el mismo sitio.
 */
export const normalizar = (nombre: string): string =>
  nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim();

/** El primer nombre de `existentes` que es el mismo que `nombre` al normalizarlos, o undefined. */
export const repetido = <T extends { nombre: string }>(nombre: string, existentes: readonly T[]): T | undefined => {
  const n = normalizar(nombre);
  return existentes.find((e) => normalizar(e.nombre) === n);
};
