import { describe, expect, it } from 'vitest';
import { BLOQUES } from '#lib/features/marco/menu.ts';
import { DICCIONARIOS, esIdioma, IDIOMAS, traducir } from '#lib/i18n/idiomas.ts';

/** Idiomas de la interfaz: el español es el del programa y cada diccionario dice cómo se dice en otro. */
const NOMBRES_MENU = [...new Set(BLOQUES.flat().flatMap((s) => [s.nombre, ...s.paginas.map((p) => p.nombre)]))];

describe('idiomas de la interfaz', () => {
  it('cada sección y pantalla del menú está en todos los idiomas', () => {
    for (const [idioma, d] of Object.entries(DICCIONARIOS))
      expect(
        NOMBRES_MENU.filter((n) => !Object.hasOwn(d, n)),
        `faltan en «${idioma}»`,
      ).toEqual([]);
  });

  it('ningún diccionario tiene una traducción vacía, y todos traen las mismas claves', () => {
    const claves = Object.values(DICCIONARIOS).map((d) => Object.keys(d).sort());
    for (const c of claves) expect(c).toEqual(claves[0]);
    for (const d of Object.values(DICCIONARIOS)) expect(Object.values(d).filter((v) => !v.trim())).toEqual([]);
  });

  it('traduce, y lo que aún no está traducido sale en español en vez de vacío', () => {
    expect(traducir('Órdenes de trabajo', 'en')).toBe('Work orders');
    expect(traducir('Órdenes de trabajo', 'ca')).toBe('Ordres de treball');
    expect(traducir('Órdenes de trabajo', 'es')).toBe('Órdenes de trabajo');
    expect(traducir('Un texto que nadie ha traducido', 'en')).toBe('Un texto que nadie ha traducido');
  });

  it('solo valen los idiomas que tiene la interfaz', () => {
    expect(Object.keys(IDIOMAS)).toEqual(['es', 'ca', 'en']);
    expect(esIdioma('en')).toBe(true);
    expect(esIdioma('fr')).toBe(false);
    expect(esIdioma('toString')).toBe(false);
  });
});
