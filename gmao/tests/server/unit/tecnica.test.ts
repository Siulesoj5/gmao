import { describe, expect, it } from 'vitest';
import {
  leerCampos,
  leerValor,
  mismoDato,
  PLANTILLA_INICIAL,
} from '../../../apps/server/src/features/activos/domain/tecnica.ts';

const potencia = PLANTILLA_INICIAL[0]!;

describe('datos técnicos', () => {
  it('a un dato nuevo le pone un nombre interno que no está cogido', () => {
    const campos = leerCampos([
      { clave: 'presion_maxima', nombre: 'Presión de prueba', tipo: 'numero', unidad: 'bar' },
      { nombre: 'Presión máxima', tipo: 'numero', unidad: 'MPa', decimales: 1 },
      { nombre: '¿Tiene freno?', tipo: 'si_no', unidad: 'x', opciones: ['a'] },
    ]);
    expect(campos.map((x) => x.clave)).toEqual(['presion_maxima', 'presion_maxima_2', 'tiene_freno']);
    expect(campos[2]).toMatchObject({ unidad: '', opciones: [] });
  });

  it('no admite dos datos iguales, límites al revés ni listas de una sola opción', () => {
    const uno = { nombre: 'A', tipo: 'texto' };
    expect(() => leerCampos([uno, { ...uno, nombre: 'a' }])).toThrow('iguales');
    expect(() => leerCampos([{ nombre: 'A', tipo: 'numero', minimo: 5, maximo: 5 }])).toThrow('mínimo');
    expect(() => leerCampos([{ nombre: 'A', tipo: 'opcion', opciones: ['x', 'x', ' '] }])).toThrow('opciones');
    expect(() => leerCampos([])).toThrow('Falta');
  });

  it('la misma medida en otra unidad es otro dato', () => {
    expect(mismoDato(potencia, { ...potencia, unidad: 'CV' })).toBe(false);
    expect(mismoDato(potencia, { ...potencia })).toBe(true);
  });

  it('comprueba cada valor según lo que es', () => {
    const de = (x: object) => leerCampos([{ nombre: 'X', ...x }])[0]!;
    expect(leerValor(potencia, '7,50'.replace(',', '.'))).toBe('7.5');
    expect(() => leerValor(potencia, '7.505')).toThrow('2 decimales');
    expect(() => leerValor(potencia, '-1')).toThrow('Potencia');
    expect(leerValor(de({ tipo: 'fecha' }), '2026-02-28')).toBe('2026-02-28');
    expect(() => leerValor(de({ tipo: 'fecha' }), '2026-02-30')).toThrow();
    expect(() => leerValor(de({ tipo: 'opcion', opciones: ['a', 'b'] }), 'c')).toThrow('lista');
    expect(() => leerValor(de({ tipo: 'si_no' }), 'quizá')).toThrow('sí o no');
    expect(() => leerValor(de({ tipo: 'texto' }), ' ')).toThrow('Falta');
  });
});
