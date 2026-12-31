import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CA } from '#lib/i18n/ca.ts';
import { EN } from '#lib/i18n/en.ts';

/** Todos los archivos de la web, para buscar los textos que se pasan a t(). */
function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? archivos(p) : /\.(svelte|ts)$/.test(n) ? [p] : [];
  });
}
const raiz = join(import.meta.dirname, '../../../apps/web/src');
/** Lo que se traduce con un texto que no está escrito en la llamada: la pantalla lo pasa a t() por una variable. */
const POR_VARIABLE = ['Fin de acceso', 'Responsable', 'opcional', 'Pendiente', 'Aceptada', 'Anulada', 'Caducada'];

const usadas = [
  ...new Set([
    ...archivos(raiz).flatMap((f) =>
      [...readFileSync(f, 'utf8').matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'\s*,?\s*\)/g)].map((m) =>
        m[1]!.replace(/\\'/g, "'"),
      ),
    ),
    ...POR_VARIABLE,
  ]),
];

describe('textos de la interfaz traducidos', () => {
  it('se encuentran los textos que pasan por t()', () => {
    expect(usadas.length).toBeGreaterThan(50);
  });

  it('cada texto que pasa por t() está en catalán y en inglés', () => {
    expect(usadas.filter((k) => !Object.hasOwn(CA, k))).toEqual([]);
    expect(usadas.filter((k) => !Object.hasOwn(EN, k))).toEqual([]);
  });

  it('ninguna traducción está vacía', () => {
    for (const d of [CA, EN]) expect(Object.entries(d).filter(([, v]) => !v.trim())).toEqual([]);
  });
});
