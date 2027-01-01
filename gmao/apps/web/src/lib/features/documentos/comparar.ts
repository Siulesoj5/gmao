import type { Revision } from './etiquetas.ts';

export interface Linea {
  que: 'igual' | 'quitada' | 'nueva';
  texto: string;
}

/**
 * Qué líneas se han quitado y cuáles son nuevas, con la subsecuencia común más larga (Hunt y McIlroy, «An Algorithm for
 * Differential File Comparison», Bell Laboratories, 1976).
 */
export function compararTexto(antes: string, ahora: string): Linea[] {
  const a = antes ? antes.split(/\r?\n/) : [];
  const b = ahora ? ahora.split(/\r?\n/) : [];
  const largo = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      largo[i]![j] = a[i] === b[j] ? largo[i + 1]![j + 1]! + 1 : Math.max(largo[i + 1]![j]!, largo[i]![j + 1]!);
  const r: Linea[] = [];
  let [i, j] = [0, 0];
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      r.push({ que: 'igual', texto: a[i]! });
      i++;
      j++;
    } else if (i < a.length && (j === b.length || largo[i + 1]![j]! >= largo[i]![j + 1]!))
      r.push({ que: 'quitada', texto: a[i++]! });
    else r.push({ que: 'nueva', texto: b[j++]! });
  }
  return r;
}

/** Los archivos que cambian. Con el mismo contenido son el mismo archivo, aunque se llame de otra manera. */
export function compararArchivos(antes: Revision['archivos'], ahora: Revision['archivos']): Linea[] {
  const mismo = (x: Revision['archivos'][number], y: Revision['archivos'][number]) =>
    x.huella !== null && y.huella !== null ? x.huella === y.huella : x.nombre === y.nombre;
  return [
    ...antes.filter((x) => !ahora.some((y) => mismo(x, y))).map((x) => ({ que: 'quitada' as const, texto: x.nombre })),
    ...ahora.filter((x) => !antes.some((y) => mismo(x, y))).map((x) => ({ que: 'nueva' as const, texto: x.nombre })),
  ];
}
