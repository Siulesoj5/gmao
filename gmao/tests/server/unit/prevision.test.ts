import { describe, expect, it } from 'vitest';
import {
  capacidadPorMes,
  mesesDesde,
  primeraFalta,
  vecesPrevistas,
} from '../../../apps/server/src/features/preventivo/domain/prevision.ts';

const base = { ultima_fecha: '2027-01-01', ultimas_horas: 0, horas_uso: 0, horas_dia: 0 };

describe('los días en que tocará un plan', () => {
  it('por fecha, uno detrás de otro; lo atrasado cuenta hoy', () => {
    const p = { ...base, frecuencia_tipo: 'dias', frecuencia_valor: 30 } as const;
    expect(vecesPrevistas(p, '2027-01-10', '2027-03-31')).toEqual(['2027-01-31', '2027-03-02']);
    // Tocaba el 31 de enero: hoy, 5 de febrero, y desde ahí a los 30 días.
    expect(vecesPrevistas(p, '2027-02-05', '2027-03-31')).toEqual(['2027-02-05', '2027-03-07']);
    // En fecha fija, el siguiente sigue siendo el 2 de marzo.
    expect(vecesPrevistas({ ...p, fija: 1 }, '2027-02-05', '2027-03-31')).toEqual(['2027-02-05', '2027-03-02']);
  });
  it('por horas, al ritmo de la máquina; sin ritmo no se sabe', () => {
    const p = { ...base, frecuencia_tipo: 'horas', frecuencia_valor: 100, horas_uso: 60 } as const;
    // Faltan 40 h a 8 h al día: 5 días. Luego 100 h: 12,5, el 13.º.
    expect(vecesPrevistas({ ...p, horas_dia: 8 }, '2027-01-01', '2027-01-20')).toEqual(['2027-01-06', '2027-01-19']);
    expect(vecesPrevistas(p, '2027-01-01', '2027-12-31')).toBeNull();
  });
  it('por lo que llegue antes, y respetando el día al que se aplazó', () => {
    const p = { ...base, frecuencia_tipo: 'meses', frecuencia_valor: 1, cada_horas: 100, horas_dia: 5 } as const;
    // 100 h a 5 h al día: cada 20 días, antes que el mes.
    expect(vecesPrevistas(p, '2027-01-01', '2027-02-15')).toEqual(['2027-01-21', '2027-02-10']);
    expect(vecesPrevistas({ ...p, aplazado_a: '2027-01-25' }, '2027-01-01', '2027-02-15')).toEqual([
      '2027-01-25',
      '2027-02-14',
    ]);
  });
});

it('los meses cruzan el año y la capacidad del primero cuenta lo que queda', () => {
  expect(mesesDesde('2026-12-30', 3)).toEqual({ meses: ['2026-12', '2027-01', '2027-02'], hasta: '2027-02-28' });
  // 70 h a la semana son 10 al día: 2 días, 31 y 28.
  expect(capacidadPorMes(['2026-12', '2027-01', '2027-02'], '2026-12-30', 70)).toEqual([20, 310, 280]);
});

it('dice el primer día en que no llega lo que hay', () => {
  const usos = [
    { fecha: '2027-03-01', cantidad: 2 },
    { fecha: '2027-01-01', cantidad: 2 },
    { fecha: '2027-02-01', cantidad: 2 },
  ];
  expect(primeraFalta(usos, 4)).toBe('2027-03-01');
  expect(primeraFalta(usos, 1)).toBe('2027-01-01');
  expect(primeraFalta(usos, 6)).toBeNull();
});
