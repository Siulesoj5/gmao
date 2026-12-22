import { afterEach, describe, expect, it } from 'vitest';
import {
  cantidadDe,
  conProtocolo,
  decimalesDe,
  limpiarPegado,
  motivo,
  reglaDe,
  seExcede,
  vigilarValores,
  type Regla,
} from '#lib/ui/valores-campo.ts';

function campo(atributos: Record<string, string>): HTMLInputElement {
  const el = document.createElement('input');
  for (const [k, v] of Object.entries(atributos)) el.setAttribute(k, v);
  document.body.appendChild(el);
  return el;
}
const regla = (a: Record<string, string>): Regla => reglaDe(campo(a))!;
const PIEZAS = { type: 'number', min: '0', max: '1000' };
const EUROS = { type: 'number', min: '0', step: '0.01' };
const MEDIDA = { type: 'number', step: 'any' };

/** Teclea un carácter. Devuelve si el campo lo ha admitido. */
const teclear = (el: HTMLInputElement, key: string) =>
  el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

/** Lo mismo sin teclado físico: el móvil o un texto arrastrado. */
const insertar = (el: HTMLInputElement, data: string) =>
  el.dispatchEvent(new InputEvent('beforeinput', { data, bubbles: true, cancelable: true }));

let parar = () => {};
afterEach(() => {
  parar();
  document.body.replaceChildren();
});

describe('lo que admite cada campo al escribir', () => {
  it('en un número entero, solo cifras', () => {
    const r = regla(PIEZAS);
    expect(motivo(r, '7')).toBe('');
    expect(motivo(r, 'f')).toBe('Solo números');
    expect(motivo(r, 'e')).toBe('Solo números');
    expect(motivo(r, ',')).toBe('Sin decimales');
    expect(motivo(r, '-')).toBe('No puede ser negativo');
  });

  it('con decimales, una sola coma; en negativo, solo si el campo lo admite', () => {
    expect(motivo(regla(EUROS), ',', '12')).toBe('');
    expect(motivo(regla(EUROS), ',', '12.5')).toBe('Ya tiene decimales');
    expect(motivo(regla(MEDIDA), '-')).toBe('');
    expect(motivo(regla(MEDIDA), '-', '-3')).toBe('Ya es negativo');
  });

  it('en teléfonos, emails, nombres, códigos, NIF y fechas, lo suyo', () => {
    expect(motivo(regla({ type: 'tel' }), 'a')).not.toBe('');
    expect(motivo(regla({ type: 'tel' }), '+')).toBe('');
    expect(motivo(regla({ type: 'email' }), ' ')).not.toBe('');
    expect(motivo(regla({ 'data-solo': 'nombre' }), '3')).not.toBe('');
    expect([..."Mª José O'Brien-Núñez"].every((c) => !motivo(regla({ 'data-solo': 'nombre' }), c))).toBe(true);
    expect(motivo(regla({ 'data-solo': 'codigo' }), 'ñ')).not.toBe('');
    expect(motivo(regla({ 'data-solo': 'nif' }), '*')).not.toBe('');
    expect(motivo(regla({ 'data-fecha': '' }), 'm')).not.toBe('');
    expect(reglaDe(campo({ type: 'text' }))).toBeNull();
  });

  it('no deja pasar del máximo ni de los decimales del paso', () => {
    expect(seExcede(regla(PIEZAS), '1000')).toBe('');
    expect(seExcede(regla(PIEZAS), '1001')).toContain('Como mucho');
    expect(seExcede(regla(EUROS), '1.25')).toBe('');
    expect(seExcede(regla(EUROS), '1.255')).toBe('Como mucho, 2 decimales');
    expect(decimalesDe('0.25')).toBe(2);
    expect(decimalesDe('')).toBe(0);
  });
});

describe('lo que se pega', () => {
  it('entiende los números escritos en español y en inglés', () => {
    expect(limpiarPegado(regla(EUROS), ' 1.234,50 € ')).toBe('1234.50');
    expect(limpiarPegado(regla(EUROS), '1,234.50')).toBe('1234.50');
    expect(limpiarPegado(regla(PIEZAS), '1.234')).toBe('1234');
    expect(limpiarPegado(regla(MEDIDA), '-3,5')).toBe('-3.5');
  });

  it('no se inventa un número de un texto ni pierde el signo o los decimales', () => {
    expect(limpiarPegado(regla(PIEZAS), 'lote 7 de 2026')).toBe('');
    expect(limpiarPegado(regla(PIEZAS), '-3')).toBe('');
    expect(limpiarPegado(regla(PIEZAS), '3,5')).toBe('');
  });

  it('quita lo que sobra en lo demás', () => {
    expect(limpiarPegado(regla({ type: 'tel' }), 'Tel. 961 234 567')).toBe('961 234 567');
    expect(limpiarPegado(regla({ type: 'email' }), ' ana@ejemplo.org ')).toBe('ana@ejemplo.org');
    expect(conProtocolo('www.ejemplo.es')).toBe('https://www.ejemplo.es');
    expect(conProtocolo('https://ejemplo.es')).toBe('https://ejemplo.es');
  });
});

describe('en el documento', () => {
  it('descarta la letra y dice por qué', () => {
    parar = vigilarValores();
    const el = campo(PIEZAS);
    expect(teclear(el, 'f')).toBe(false);
    expect(document.querySelector('.nota-campo')?.textContent).toBe('Solo números');
    expect(teclear(el, '4')).toBe(true);
    expect(insertar(el, 'f')).toBe(false);
    expect(insertar(el, '4')).toBe(true);
    expect(teclear(campo({ type: 'text' }), 'f')).toBe(true);
  });

  it('vuelve a lo que había si se pasa del máximo', () => {
    parar = vigilarValores();
    const el = campo(PIEZAS);
    for (const v of ['100', '1000', '10000']) {
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
    expect(el.value).toBe('1000');
  });
});

it('lo que va por piezas no se parte; los litros sí', () => {
  expect(cantidadDe('ud')).toEqual({ min: 1, step: 1 });
  expect(cantidadDe('Caja', true)).toEqual({ min: 0, step: 1 });
  expect(cantidadDe('l')).toEqual({ min: 0.001, step: 'any' });
});
