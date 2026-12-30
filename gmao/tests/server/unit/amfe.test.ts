import { describe, expect, it } from 'vitest';
import {
  DE_ENTRADA,
  falta,
  leerEscala,
  leerPuntos,
  npr,
  pasa,
  situacion,
} from '../../../apps/server/src/features/amfe/domain/amfe.ts';

const p = (gravedad: number, frecuencia: number, deteccion: number) => ({ gravedad, frecuencia, deteccion });
const f = (x: object = {}) => ({ ...p(5, 5, 5), aceptado: '', valorada: '2026-03-01 10:00:00', acciones: [], ...x });
const hecha = (dia: string) => [{ estado: 'hecha', hecha: `${dia} 09:00:00` }];

describe('AMFE', () => {
  it('multiplica los tres, y lo muy grave pasa aunque el producto sea bajo', () => {
    expect(npr(p(8, 5, 3))).toBe(120);
    expect(npr(p(10, 10, 10))).toBe(1000);
    expect([p(8, 5, 3), p(5, 5, 3), p(10, 1, 1), p(8, 1, 1)].map((x) => pasa(x, DE_ENTRADA))).toEqual([
      ...[true, false, true, false],
    ]);
    // Justo en el límite, pasa.
    expect(pasa(p(10, 10, 1), { ...DE_ENTRADA, limite_gravedad: 10 })).toBe(true);
  });
  it('dice cómo está cada fallo', () => {
    const s = (x: object) => situacion(f(x), DE_ENTRADA);
    expect(s({})).toBe('sin_decidir');
    expect(s(p(1, 1, 1))).toBe('bien');
    expect(s({ acciones: [{ estado: 'pendiente', hecha: null }] })).toBe('con_accion');
    expect(s({ aceptado: 'Se cambia el año que viene' })).toBe('aceptada');
    // Hecha después de puntuar: hay que volver a mirarlo. Hecha antes: ya se tuvo en cuenta.
    expect(s({ acciones: hecha('2026-03-02') })).toBe('por_revalorar');
    expect(s({ acciones: hecha('2026-02-02') })).toBe('sin_decidir');
    expect(s({ acciones: [{ estado: 'descartada', hecha: null }] })).toBe('sin_decidir');
  });
  it('dice qué falta para aprobarlo', () => {
    expect(falta([])).toEqual(['apuntar algún fallo']);
    expect(falta(['bien', 'con_accion', 'aceptada'])).toEqual([]);
    expect(falta(['sin_decidir', 'sin_decidir', 'por_revalorar'])).toHaveLength(2);
  });
  it('solo valen los puntos de la escala, y la escala va de menos a más', () => {
    expect(leerPuntos(p(8, 3, 1), DE_ENTRADA)).toEqual(p(8, 3, 1));
    expect(() => leerPuntos(p(7, 3, 1), DE_ENTRADA)).toThrow();
    expect(leerEscala({ ...DE_ENTRADA })).toEqual(DE_ENTRADA);
    expect(() => leerEscala({ ...DE_ENTRADA, gravedad: DE_ENTRADA.gravedad.toReversed() })).toThrow();
    expect(() => leerEscala({ ...DE_ENTRADA, gravedad: [{ valor: 1, texto: 'x' }] })).toThrow();
    expect(() => leerEscala({ ...DE_ENTRADA, limite_npr: 0 })).toThrow();
  });
});
