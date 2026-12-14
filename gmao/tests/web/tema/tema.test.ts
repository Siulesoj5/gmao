import { describe, expect, it } from 'vitest';
import { aplicarTema, leerTema, siguienteTema } from '#lib/features/tema/tema.ts';

describe('tema', () => {
  it('por defecto, el del dispositivo; recuerda claro u oscuro', () => {
    expect(leerTema({ getItem: () => null })).toBe('sistema');
    expect(leerTema({ getItem: () => 'oscuro' })).toBe('oscuro');
    expect(leerTema({ getItem: () => 'raro' })).toBe('sistema');
  });

  it('el botón da la vuelta: sistema → claro → oscuro → sistema', () => {
    expect([siguienteTema('sistema'), siguienteTema('claro'), siguienteTema('oscuro')]).toEqual([
      'claro',
      'oscuro',
      'sistema',
    ]);
  });

  it('pone data-theme y guarda la elección (o la borra si es la del sistema)', () => {
    const guardado = new Map<string, string>();
    const storage = {
      setItem: (k: string, v: string) => void guardado.set(k, v),
      removeItem: (k: string) => void guardado.delete(k),
    };
    const root = document.createElement('html');
    aplicarTema('oscuro', root, storage);
    expect(root.dataset.theme).toBe('dark');
    expect(guardado.get('tema')).toBe('oscuro');
    aplicarTema('sistema', root, storage);
    expect(guardado.has('tema')).toBe(false);
  });
});
