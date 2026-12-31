import { describe, expect, it } from 'vitest';
import {
  comprobarUmbrales,
  grupoDe,
  horaDe,
  METRICAS,
  nivel,
  resumir,
  textoAlerta,
} from '../../../apps/server/src/features/observabilidad/domain/metricas.ts';

describe('observabilidad', () => {
  it('resume los contadores de un periodo', () => {
    // 200 + 800 = 1000 peticiones; 3 + 7 = 10 fallos (1 %); 20 + 30 = 50 lentas (5 %);
    // 40 000 + 210 000 = 250 000 ms en total → 250 ms de media; disponibilidad 100 − 1 = 99 %.
    expect(
      resumir([
        { peticiones: 200, errores: 3, lentas: 20, ms_total: 40_000 },
        { peticiones: 800, errores: 7, lentas: 30, ms_total: 210_000 },
      ]),
    ).toEqual({ peticiones: 1000, disponibilidad: 99, errores: 1, lentas: 5, latencia: 250 });
    // 1 fallo en 3 peticiones: 33,33 % de fallos y 66,667 % de disponibilidad (redondeados).
    expect(resumir([{ peticiones: 3, errores: 1, lentas: 0, ms_total: 10 }])).toMatchObject({
      disponibilidad: 66.667,
      errores: 33.33,
      latencia: 3,
    });
    expect(resumir([])).toEqual({ peticiones: 0, disponibilidad: null, errores: null, lentas: null, latencia: null });
  });

  it('compara con los umbrales en los dos sentidos', () => {
    const errores = METRICAS.errores; // aviso desde 1 %, crítico desde 5 %
    expect(nivel(0.5, errores)).toBe('bien');
    expect(nivel(1, errores)).toBe('aviso');
    expect(nivel(5, errores)).toBe('critico');
    const disponibilidad = METRICAS.disponibilidad; // aviso por debajo de 99,5 %, crítico por debajo de 99 %
    expect(nivel(99.5, disponibilidad)).toBe('bien');
    expect(nivel(99.2, disponibilidad)).toBe('aviso');
    expect(nivel(98.9, disponibilidad)).toBe('critico');
    expect(nivel(null, disponibilidad)).toBe('sin_datos');
  });

  it('solo admite umbrales con sentido', () => {
    expect(() => comprobarUmbrales('errores', 2, 10)).not.toThrow();
    expect(() => comprobarUmbrales('errores', 10, 2)).toThrow('menor que el de aviso');
    expect(() => comprobarUmbrales('disponibilidad', 99, 99.9)).toThrow('mayor que el de aviso');
    expect(() => comprobarUmbrales('errores', 2, 120)).toThrow('100');
    expect(() => comprobarUmbrales('latencia', -1, 10)).toThrow('positivos');
  });

  it('agrupa por la ruta registrada, no por lo que se pide', () => {
    expect(grupoDe('/api/expedientes/:id/estado')).toBe('expedientes');
    expect(grupoDe('/api/v1/ordenes/:id')).toBe('ordenes');
    expect(grupoDe('/api/*')).toBe('sin_ruta');
    expect(grupoDe('*')).toBe('sin_ruta');
    expect(horaDe(new Date('2026-12-31T19:42:10Z'))).toBe('2026-12-31 19:00');
  });

  it('el texto de una alerta dice la métrica, el valor y el umbral', () => {
    expect(textoAlerta('errores', 'critico', 7.5, 5)).toBe('Crítico: fallos del servidor en 7,5 % (crítico desde 5 %)');
    expect(textoAlerta('disponibilidad', 'aviso', 99.2, 99.5)).toBe(
      'Aviso: disponibilidad en 99,2 % (aviso por debajo de 99,5 %)',
    );
  });
});
