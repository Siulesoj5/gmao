import { describe, expect, it } from 'vitest';
import { aplicarTema, ETIQUETA_TEMA, leerTema, siguienteTema } from '#lib/features/tema/tema.ts';

describe('tema', () => {
  it('por defecto, el oscuro; recuerda el claro', () => {
    expect(leerTema({ getItem: () => null })).toBe('oscuro');
    expect(leerTema({ getItem: () => 'claro' })).toBe('claro');
    expect(leerTema({ getItem: () => 'raro' })).toBe('oscuro');
  });

  it('el botón cambia de uno a otro y dice a cuál pasa', () => {
    expect([siguienteTema('oscuro'), siguienteTema('claro')]).toEqual(['claro', 'oscuro']);
    expect(ETIQUETA_TEMA.oscuro).toBe('Cambiar a tema claro');
  });

  it('pone data-theme y guarda la elección', () => {
    const guardado = new Map<string, string>();
    const storage = { setItem: (k: string, v: string) => void guardado.set(k, v) };
    const root = document.createElement('html');
    aplicarTema('claro', root, storage);
    expect(root.dataset.theme).toBe('light');
    expect(guardado.get('tema')).toBe('claro');
    aplicarTema('oscuro', root, storage);
    expect(root.dataset.theme).toBe('dark');
  });
});
