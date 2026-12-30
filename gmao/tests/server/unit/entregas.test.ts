import { describe, expect, it } from 'vitest';
import { cuandoCambiar, dotacionDe } from '../../../apps/server/src/features/entregas/domain/dotacion.ts';

const HOY = '2027-03-10';
const casco = { epi: 'CASCO', repuesto_id: 1, quedan: 1, cambiar: null, respuesta: null };
const pide = (epi: string, cantidad = 1) => ({ epi, repuesto_id: null, nombre: epi, cantidad });

describe('lo que tiene que tener cada persona', () => {
  it('no cuenta lo que hay que cambiar ya ni lo que no está bien', () => {
    const falta = (x: object) => dotacionDe([pide('CASCO')], [{ ...casco, ...x }], HOY)[0]!.falta;
    expect(falta({})).toBe(0);
    expect(falta({ cambiar: '2027-03-10' })).toBe(0);
    expect(falta({ cambiar: '2027-03-09' })).toBe(1);
    expect(falta({ respuesta: 'no_conforme' })).toBe(1);
    expect(falta({ quedan: 0 })).toBe(1);
  });

  it('si dos trabajos piden lo mismo, cuenta el que pide más', () => {
    expect(dotacionDe([pide('CASCO'), pide('CASCO', 2), pide('BOTAS')], [casco], HOY)).toEqual([
      { nombre: 'CASCO', cantidad: 2, tiene: 1, falta: 1 },
      { nombre: 'BOTAS', cantidad: 1, tiene: 0, falta: 1 },
    ]);
  });

  it('una herramienta concreta solo vale si es esa', () => {
    const llave = { epi: null, repuesto_id: 7, nombre: 'Llave', cantidad: 1 };
    expect(dotacionDe([llave], [{ ...casco, epi: null, repuesto_id: 8 }], HOY)[0]!.falta).toBe(1);
    expect(dotacionDe([llave], [{ ...casco, epi: null, repuesto_id: 7 }], HOY)[0]!.falta).toBe(0);
  });

  it('se cambia cuando lo dice el fabricante o cuando caduca, lo que llegue antes', () => {
    expect(cuandoCambiar('2027-01-31', 1, null)).toBe('2027-02-28');
    expect(cuandoCambiar('2027-01-31', 24, '2028-01-01')).toBe('2028-01-01');
    expect(cuandoCambiar('2027-01-31', 6, '2028-01-01')).toBe('2027-07-31');
    expect(cuandoCambiar('2027-01-31', null, null)).toBeNull();
  });
});
