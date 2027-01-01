import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Luminancia relativa y contraste según WCAG 2.2 (definiciones de «relative luminance» y «contrast ratio»). */
const luminancia = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contraste = (a: string, b: string): number => {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};

const css = readFileSync('apps/web/src/app.css', 'utf8');
const colores = (tema: string): Record<string, string> => {
  const desde = css.indexOf(`:root[data-theme='${tema}'] {`);
  const bloque = css.slice(desde, css.indexOf('\n}', desde));
  return Object.fromEntries([...bloque.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map((m) => [m[1]!, m[2]!]));
};

// Texto y fondo sobre el que se escribe. 4,5 es el mínimo del criterio 1.4.3 para letra de tamaño normal.
const PAREJAS: [string, string][] = [
  ['text', 'bg'],
  ['text', 'hoja'],
  ['text', 'panel-2'],
  ['text', 'accent-soft'],
  ['muted', 'bg'],
  ['muted', 'hoja'],
  ['muted', 'panel-2'],
  ['link', 'hoja'],
  ['link', 'panel-2'],
  ['link', 'accent-soft'],
  ['accent-text', 'accent'],
  ['ok', 'ok-soft'],
  ['warn', 'warn-soft'],
  ['danger', 'danger-soft'],
  ['danger', 'hoja'],
  ['violeta', 'violeta-soft'],
];

describe('contraste de los colores', () => {
  it('la cuenta coincide con valores conocidos: negro sobre blanco 21 y #767676 sobre blanco 4,54', () => {
    expect(contraste('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contraste('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
  });

  for (const tema of ['light', 'dark']) {
    const c = colores(tema);
    it.each(PAREJAS)(`en el tema ${tema}, %s se lee sobre %s`, (letra, fondo) => {
      expect(c[letra], letra).toBeDefined();
      expect(c[fondo], fondo).toBeDefined();
      expect(contraste(c[letra]!, c[fondo]!)).toBeGreaterThanOrEqual(4.5);
    });
  }
});
