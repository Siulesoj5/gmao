import { describe, expect, it } from 'vitest';
import {
  evaluar,
  leerMetodo,
  leerPuntos,
  METODO_INICIAL,
} from '../../../apps/server/src/features/activos/domain/criticidad.ts';

const puntos = (
  seguridad: number,
  ambiente: number,
  produccion: number,
  calidad: number,
  coste: number,
  redundancia: number,
) => ({
  seguridad,
  ambiente,
  produccion,
  calidad,
  coste,
  redundancia,
});

describe('criticidad con criterios', () => {
  it('media ponderada, con valores calculados a mano (pesos 25, 15, 25, 15, 10 y 10; suman 100)', () => {
    // 25·2 + 15·1 + 25·4 + 15·3 + 10·3 + 10·5 = 50 + 15 + 100 + 45 + 30 + 50 = 290; 290 / 100 = 2,9
    expect(evaluar(METODO_INICIAL, puntos(2, 1, 4, 3, 3, 5))).toEqual({ media: 2.9, nivel: 'media', por_veto: '' });
    // Un punto más de coste: 300 / 100 = 3,0, justo en el límite de alta.
    expect(evaluar(METODO_INICIAL, puntos(2, 1, 4, 3, 4, 5))).toMatchObject({ media: 3, nivel: 'alta' });
    expect(evaluar(METODO_INICIAL, puntos(1, 1, 1, 1, 1, 1))).toMatchObject({ media: 1, nivel: 'baja' });
    // 25·4 + 15·4 + 25·4 + 15·4 + 10·4 + 10·4 = 400; 400 / 100 = 4
    expect(evaluar(METODO_INICIAL, puntos(4, 4, 4, 4, 4, 4))).toMatchObject({ media: 4, nivel: 'critica' });
  });

  it('una consecuencia grave no se esconde en la media', () => {
    // 25·5 + 75·1 = 200; 200 / 100 = 2: sería media, pero la seguridad la hace crítica.
    expect(evaluar(METODO_INICIAL, puntos(5, 1, 1, 1, 1, 1))).toEqual({
      media: 2,
      nivel: 'critica',
      por_veto: 'Seguridad de las personas',
    });
  });

  it('los pesos no tienen que sumar 100', () => {
    const m = leerMetodo({
      ...METODO_INICIAL,
      criterios: METODO_INICIAL.criterios.map((x) => ({
        ...x,
        peso: x.clave === 'coste' ? 2 : x.clave === 'calidad' ? 1 : 0,
      })),
    });
    // (2·4 + 1·2) / 3 = 3,333…
    expect(evaluar(m, puntos(1, 1, 1, 2, 4, 1))).toMatchObject({ media: 3.33, nivel: 'alta' });
  });

  it('no admite un método incompleto ni puntos que faltan', () => {
    const { criterios, limites } = METODO_INICIAL;
    expect(() => leerMetodo({ criterios: criterios.slice(1), limites })).toThrow('No se puede quitar');
    expect(() => leerMetodo({ criterios: [...criterios, criterios[0]], limites })).toThrow('iguales');
    expect(() => leerMetodo({ criterios, limites: { media: 3, alta: 3, critica: 4 } })).toThrow('menor a mayor');
    expect(() => leerMetodo({ criterios: criterios.map((x) => ({ ...x, peso: 0 })), limites })).toThrow('peso');
    expect(() => leerMetodo({ criterios: criterios.map((x) => ({ ...x, veto: null })), limites })).toThrow('seguridad');
    expect(() => leerPuntos(METODO_INICIAL, { seguridad: 3 })).toThrow('Falta puntuar «Medio ambiente»');
    expect(() => leerPuntos(METODO_INICIAL, puntos(6, 1, 1, 1, 1, 1))).toThrow();
  });
});
