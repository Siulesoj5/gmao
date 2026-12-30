import { describe, expect, it } from 'vitest';
import { type Cuota, diasDeCuota, repartir } from '../../../apps/server/src/features/costes/domain/cuotas.ts';

const c = (b: Partial<Cuota> = {}): Cuota => ({
  ...{ estado: 'vigente', desde: '2026-01-31', hasta: null, renueva_meses: null, preaviso_dias: 0 },
  ...{ max_intervenciones: null, cuota: 100, cuota_cada: 'mes', ...b },
});

describe('días de cuota', () => {
  it('cuenta desde el primer día sin correrse en los meses cortos', () => {
    // El 31 de enero más un mes es el 28 de febrero, y el siguiente vuelve al 31.
    expect(diasDeCuota(c(), '2026-01-01', '2026-04-30')).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
    ]);
    expect(diasDeCuota(c({ cuota_cada: 'trimestre' }), '2026-02-01', '2026-12-31')).toEqual([
      ...['2026-04-30', '2026-07-31', '2026-10-31'],
    ]);
    expect(diasDeCuota(c({ cuota_cada: 'anio' }), '2026-01-01', '2027-12-31')).toEqual(['2026-01-31', '2027-01-31']);
    expect(diasDeCuota(c({ cuota_cada: 'unica' }), '2026-01-01', '2027-12-31')).toEqual(['2026-01-31']);
  });

  it('se para al acabar el contrato, salvo que se renueve, y no cuenta si no está en vigor', () => {
    const corto = { desde: '2026-01-01', hasta: '2026-02-28' };
    expect(diasDeCuota(c(corto), '2026-01-01', '2026-12-31')).toEqual(['2026-01-01', '2026-02-01']);
    expect(diasDeCuota(c({ ...corto, renueva_meses: 12 }), '2026-01-01', '2026-12-31')).toHaveLength(12);
    expect(diasDeCuota(c({ estado: 'suspendida' }), '2026-01-01', '2026-12-31')).toEqual([]);
  });
});

it('el reparto siempre suma el importe', () => {
  expect(repartir(100, 3)).toEqual([33.34, 33.33, 33.33]);
  expect(repartir(0.05, 2)).toEqual([0.03, 0.02]);
  expect(repartir(80, 1)).toEqual([80]);
});
