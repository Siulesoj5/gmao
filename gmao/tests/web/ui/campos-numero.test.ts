import { afterEach, describe, expect, it, vi } from 'vitest';
import { ANCHO_BOTON, REPETIR, pasoSiguiente, vigilarNumeros, zonaDe } from '#lib/ui/campos-numero.ts';

describe('campos de número con − y +', () => {
  it('reparte el campo en restar, escribir y sumar', () => {
    expect(zonaDe(5, 140)).toBe(-1);
    expect(zonaDe(ANCHO_BOTON - 1, 140)).toBe(-1);
    expect(zonaDe(70, 140)).toBe(0);
    expect(zonaDe(140 - ANCHO_BOTON + 1, 140)).toBe(1);
    // Un campo demasiado estrecho no tiene botones: todo es para escribir.
    expect(zonaDe(5, 60)).toBe(0);
  });

  it('da pasos respetando el paso, el mínimo y el máximo', () => {
    expect(pasoSiguiente('250', {}, 1)).toBe('251');
    expect(pasoSiguiente('250', { step: 'any' }, -1)).toBe('249');
    expect(pasoSiguiente('0.2', { step: '0.1' }, 1)).toBe('0.3');
    expect(pasoSiguiente('2.37', { step: '0.1' }, 1)).toBe('2.47');
    expect(pasoSiguiente('0', { min: '0' }, -1)).toBe('0');
    expect(pasoSiguiente('24', { max: '24', step: '0.1' }, 1)).toBe('24');
    expect(pasoSiguiente('3,5', { step: '0.5' }, 1)).toBe('4');
  });

  it('un campo vacío empieza en 0, o en el mínimo si 0 no cabe', () => {
    expect(pasoSiguiente('', {}, 1)).toBe('0');
    expect(pasoSiguiente('', { min: '1' }, 1)).toBe('1');
    expect(pasoSiguiente('', { min: '0.001', step: 'any' }, -1)).toBe('0.001');
  });

  describe('al pulsar', () => {
    let deshacer: () => void = () => {};
    afterEach(() => {
      deshacer();
      vi.useRealTimers();
    });

    function campo(valor: string) {
      document.body.innerHTML = `<input type="number" min="0" value="${valor}">`;
      const c = document.querySelector('input')!;
      c.getBoundingClientRect = () =>
        ({ left: 100, width: 140, top: 0, height: 32, right: 240, bottom: 32 }) as DOMRect;
      return c;
    }
    const pulsar = (c: HTMLInputElement, x: number) =>
      c.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: x, cancelable: true }));

    it('el + suma uno, avisa como si se escribiera y no quita el foco a nadie', () => {
      deshacer = vigilarNumeros();
      const c = campo('4');
      const escrito = vi.fn();
      c.addEventListener('input', escrito);
      pulsar(c, 235);
      document.dispatchEvent(new PointerEvent('pointerup'));
      expect(c.value).toBe('5');
      expect(escrito).toHaveBeenCalledTimes(1);
    });

    it('en medio no hace nada: ahí se escribe', () => {
      deshacer = vigilarNumeros();
      const c = campo('4');
      pulsar(c, 170);
      expect(c.value).toBe('4');
    });

    it('mantenido, repite cada vez más deprisa y para al soltar', () => {
      vi.useFakeTimers();
      deshacer = vigilarNumeros();
      const c = campo('100');
      pulsar(c, 105);
      expect(c.value).toBe('99');
      vi.advanceTimersByTime(REPETIR.espera);
      expect(c.value).toBe('98');
      // Con la aceleración, en un segundo más caben más pasos que al ritmo inicial.
      vi.advanceTimersByTime(1000);
      const pasos = 98 - Number(c.value);
      expect(pasos).toBeGreaterThan(1000 / REPETIR.inicial);
      document.dispatchEvent(new PointerEvent('pointerup'));
      const quieto = c.value;
      vi.advanceTimersByTime(1000);
      expect(c.value).toBe(quieto);
    });

    it('no baja del mínimo aunque se mantenga', () => {
      vi.useFakeTimers();
      deshacer = vigilarNumeros();
      const c = campo('2');
      pulsar(c, 105);
      vi.advanceTimersByTime(3000);
      expect(c.value).toBe('0');
    });
  });
});
