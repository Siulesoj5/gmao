import { expect, it } from 'vitest';
import { pideMotivoOferta } from '../../../apps/server/src/features/servicios/domain/reglas.ts';
import { cumplidos, medidas, type Tiempos } from '../../../apps/server/src/features/servicios/domain/tiempos.ts';

const t = (b: Partial<Tiempos> = {}): Tiempos => ({
  ...{ avisado: '2026-03-02 08:00:00', llega: null, resuelve: null, espera_horas: 0, horas_llegada: 4 },
  ...{ horas_solucion: 24, ...b },
});
const AHORA = '2026-03-02 14:00:00';

it('mide desde el aviso y descuenta de la solución lo que se le ha hecho esperar', () => {
  // De 8:00 a 14:00 son 6 h: ya se pasan las 4 h de llegada, y quedan para las 24 h de la solución.
  expect(medidas(t(), AHORA)).toEqual({
    llegada: { horas: 6, cuentan: 6, pactadas: 4, estado: 'tarde' },
    solucion: { horas: 6, cuentan: 6, pactadas: 24, estado: 'en_plazo' },
  });
  // De las 8:00 del 2 a las 11:00 del 3 son 27 h; con 5 h de espera cuentan 22.
  const hecho = t({ llega: '2026-03-02 11:30:00', resuelve: '2026-03-03 11:00:00', espera_horas: 5 });
  expect(medidas(hecho, AHORA)).toMatchObject({
    llegada: { horas: 3.5, estado: 'a_tiempo' },
    solucion: { horas: 27, cuentan: 22, estado: 'a_tiempo' },
  });
  expect(medidas(t({ horas_llegada: null }), AHORA).llegada.estado).toBeNull();
});

it('el porcentaje solo cuenta lo que ya se sabe', () => {
  // Llega a tiempo y resuelve tarde (1 de 2), y otra que ya no llega a tiempo (0 de 1): 1 de 3.
  const una = t({ llega: '2026-03-02 09:00:00', resuelve: '2026-03-04 08:00:00' });
  expect(cumplidos([una, t()], AHORA)).toBe(33.3);
  expect(cumplidos([t({ horas_llegada: null })], AHORA)).toBeNull();
});

it('elegir una oferta pide explicarlo si no salta a la vista', () => {
  const o = (id: number, importe: number, excluye = '') => ({ id, importe, excluye });
  expect(pideMotivoOferta(o(1, 100), [o(1, 100), o(2, 120)])).toBe(false);
  expect(pideMotivoOferta(o(2, 120), [o(1, 100), o(2, 120)])).toBe(true);
  expect(pideMotivoOferta(o(1, 100, 'Portes'), [o(1, 100, 'Portes'), o(2, 120)])).toBe(true);
  expect(pideMotivoOferta(o(1, 100), [o(1, 100)])).toBe(true);
});
