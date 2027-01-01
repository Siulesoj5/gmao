import { describe, expect, it } from 'vitest';
import { entra, type Fila, noCuadra, ordenar } from '../../../apps/web/src/lib/features/almacen/importancia.ts';

const fila = (x: Partial<Fila>): Fila => ({
  ...{ id: 1, codigo: 'A', descripcion: '', unidad: 'ud', critico: false, stock_critico: 0, nivel: null },
  ...{ recomendado: 0, maquinas: 1, sin_mirar: 0, propuestas: 0, revisar: null },
  ...x,
});

describe('lista de los repuestos más importantes', () => {
  it('dice cuándo la ficha no cuadra', () => {
    expect(noCuadra(fila({}))).toBe(false);
    expect(noCuadra(fila({ nivel: 'alta', recomendado: 2 }))).toBe(true);
    expect(noCuadra(fila({ nivel: 'alta', critico: true, recomendado: 2, stock_critico: 1 }))).toBe(true);
    expect(noCuadra(fila({ nivel: 'alta', critico: true, recomendado: 2, stock_critico: 3 }))).toBe(false);
    expect(noCuadra(fila({ nivel: 'baja', critico: true }))).toBe(true);
  });
  it('filtra y ordena de más a menos', () => {
    const hoy = '2027-01-02';
    expect(entra(fila({ revisar: '2027-01-02' }), 'revisar', hoy)).toBe(true);
    expect(entra(fila({ revisar: '2027-01-03' }), 'revisar', hoy)).toBe(false);
    expect(
      ordenar([fila({ codigo: 'Z' }), fila({ codigo: 'B', nivel: 'baja' }), fila({ codigo: 'C', nivel: 'alta' })]).map(
        (f) => f.codigo,
      ),
    ).toEqual(['C', 'B', 'Z']);
  });
});
