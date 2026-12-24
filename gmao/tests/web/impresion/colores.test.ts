import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('apps/web/src/app.css', 'utf8');

/** Los nombres de los colores (y sombras) que define el primer bloque que sigue a un texto dado. */
function variables(desde: string): string[] {
  const inicio = css.indexOf('{', css.indexOf(desde) + desde.length);
  const bloque = css.slice(inicio, css.indexOf('}', inicio));
  return [...bloque.matchAll(/^\s*(--[\w-]+):/gm)].map((m) => m[1]!);
}

describe('impresión', () => {
  it('cambia todos los colores del tema oscuro, para que en el papel no quede ninguno', () => {
    const oscuros = variables(":root[data-theme='dark']");
    const impresos = variables('Siempre los colores claros');
    expect(oscuros.length).toBeGreaterThan(20);
    expect(oscuros.filter((v) => !impresos.includes(v))).toEqual([]);
  });
});
