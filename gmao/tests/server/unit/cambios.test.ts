import { describe, expect, it } from 'vitest';
import {
  comparar,
  diferencias,
  guardarCambios,
  leerCambios,
  sinValores,
} from '../../../apps/server/src/shared/cambios.ts';

describe('historial con antes y después', () => {
  it('apunta solo lo que cambia y lo que se envía', () => {
    const nombres = { nombre: 'Nombre', notas: 'Notas', activo: 'En uso', anio: 'Año' };
    expect(
      diferencias(
        { nombre: 'Torno', notas: '', activo: 1, anio: 2010 },
        { nombre: 'Torno CNC', notas: null, activo: true, anio: undefined },
        nombres,
      ),
    ).toEqual([{ campo: 'nombre', nombre: 'Nombre', antes: 'Torno', despues: 'Torno CNC' }]);
    expect(diferencias({ anio: 2010 }, { anio: 2012 }, nombres)).toEqual([
      { campo: 'anio', nombre: 'Año', antes: '2010', despues: '2012' },
    ]);
    // Vacío pasa a valor, y al revés.
    expect(diferencias({ notas: '' }, { notas: 'Revisar' }, nombres)[0]).toMatchObject({
      antes: null,
      despues: 'Revisar',
    });
  });

  it('se guarda y se lee; lo que no se entiende es como nada', () => {
    const c = [{ campo: 'nombre', nombre: 'Nombre', antes: 'A', despues: 'B' }];
    expect(leerCambios(guardarCambios(c))).toEqual(c);
    expect(guardarCambios([])).toBe('');
    expect(leerCambios('')).toEqual([]);
    expect(leerCambios('{roto')).toEqual([]);
    expect(leerCambios('[{"x":1}]')).toEqual([]);
  });

  it('un valor muy largo se corta a 200 caracteres', () => {
    const [c] = diferencias({ notas: '' }, { notas: 'x'.repeat(500) }, { notas: 'Notas' });
    expect(c!.despues).toHaveLength(200);
    expect(c!.despues!.endsWith('…')).toBe(true);
  });
});

describe('comparar dos versiones', () => {
  /*
   * Cuentas hechas a mano. Historial de una máquina:
   *   v10: nombre Torno → Torno CNC
   *   v20: ubicación Nave 1 → Nave 2
   *   v30: nombre Torno CNC → Torno CNC 2; ubicación Nave 2 → Nave 3
   * Después de v10: nombre «Torno CNC», ubicación «Nave 1» (aún no se había tocado: lo de antes de su primer cambio).
   * Después de v30: nombre «Torno CNC 2», ubicación «Nave 3».
   * Después de v20 frente a después de v20: nada distinto.
   */
  const historial = [
    {
      id: 30,
      cambios: [
        { campo: 'nombre', nombre: 'Nombre', antes: 'Torno CNC', despues: 'Torno CNC 2' },
        { campo: 'ubicacion', nombre: 'Ubicación', antes: 'Nave 2', despues: 'Nave 3' },
      ],
    },
    { id: 10, cambios: [{ campo: 'nombre', nombre: 'Nombre', antes: 'Torno', despues: 'Torno CNC' }] },
    { id: 20, cambios: [{ campo: 'ubicacion', nombre: 'Ubicación', antes: 'Nave 1', despues: 'Nave 2' }] },
  ];

  it('cada campo vale lo último que se le puso hasta esa versión', () => {
    expect(comparar(historial, 10, 30)).toEqual([
      { campo: 'nombre', nombre: 'Nombre', en_a: 'Torno CNC', en_b: 'Torno CNC 2', distinto: true },
      { campo: 'ubicacion', nombre: 'Ubicación', en_a: 'Nave 1', en_b: 'Nave 3', distinto: true },
    ]);
    expect(comparar(historial, 20, 20).every((c) => !c.distinto)).toBe(true);
    expect(comparar(historial, 20, 30)).toMatchObject([
      { campo: 'nombre', en_a: 'Torno CNC', en_b: 'Torno CNC 2' },
      { campo: 'ubicacion', en_a: 'Nave 2', en_b: 'Nave 3' },
    ]);
  });

  it('lo que no se puede ver sale sin valores', () => {
    const c = [{ campo: 'numero_serie', nombre: 'Número de serie', antes: 'A1', despues: 'B2' }];
    expect(sinValores(c, new Set(['numero_serie']))).toEqual([{ ...c[0], antes: null, despues: null, oculto: true }]);
    expect(sinValores(c, new Set())).toEqual([{ ...c[0], oculto: false }]);
  });
});
