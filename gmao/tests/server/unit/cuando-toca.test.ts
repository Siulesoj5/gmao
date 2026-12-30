import { describe, expect, it } from 'vitest';
import { cambiosDe } from '../../../apps/server/src/features/preventivo/domain/cambios.ts';
import {
  cuentaDesde,
  diaDeHoras,
  hayQueEmitir,
  plazoDe,
  proxima,
  saltarVez,
  sumarMeses,
  vencido,
} from '../../../apps/server/src/features/preventivo/domain/vencimiento.ts';

const mensual = {
  frecuencia_tipo: 'meses',
  frecuencia_valor: 1,
  ultima_fecha: '2027-01-31',
  ultimas_horas: 100,
} as const;

describe('por fecha y por horas a la vez', () => {
  const p = { ...mensual, frecuencia_valor: 6, cada_horas: 500 };
  it('toca con lo que llegue antes', () => {
    expect(proxima(p)).toEqual({ fecha: '2027-07-31', horas: 600 });
    expect(vencido(p, 599, '2027-07-30')).toBe(false);
    expect(vencido(p, 600, '2027-02-01')).toBe(true);
    expect(vencido(p, 100, '2027-07-31')).toBe(true);
  });
  it('si tocó por horas, el plazo cuenta desde ese día', () => {
    expect(plazoDe({ ...p, margen_dias: 5 }, 600, '2027-03-01')).toEqual({ toca: '2027-03-01', limite: '2027-03-06' });
    expect(plazoDe({ ...p, margen_dias: 5 }, 100, '2027-07-20')).toEqual({ toca: '2027-07-31', limite: '2027-08-05' });
  });
  it('al saltarla, las horas cuentan desde las que lleva la máquina', () => {
    expect(saltarVez(p, 450)).toEqual({ ultima_fecha: '2027-07-31', ultimas_horas: 450 });
  });
});

describe('antelación y aplazamiento', () => {
  it('la orden se crea unos días antes, sin que cuente como vencida', () => {
    const p = { ...mensual, antelacion_dias: 7 };
    // Toca el 28 de febrero: la orden sale el 21.
    expect(hayQueEmitir(p, 0, '2027-02-20')).toBe(false);
    expect(hayQueEmitir(p, 0, '2027-02-21')).toBe(true);
    expect(vencido(p, 0, '2027-02-21')).toBe(false);
  });
  it('aplazado, manda el día nuevo aunque lleguen las horas', () => {
    const p = { ...mensual, cada_horas: 10, aplazado_a: '2027-03-15' };
    expect(proxima(p)).toEqual({ fecha: '2027-03-15', horas: null });
    expect(vencido(p, 9999, '2027-03-14')).toBe(false);
  });
});

describe('fecha fija', () => {
  const p = { ...mensual, fija: 1, dia_mes: 31 } as const;
  it('vuelve al día 31 después de febrero', () => {
    expect(sumarMeses('2027-02-28', 1, 31)).toBe('2027-03-31');
    expect(proxima({ ...p, ultima_fecha: '2027-02-28' }).fecha).toBe('2027-03-31');
    expect(proxima({ ...mensual, ultima_fecha: '2027-02-28' }).fecha).toBe('2027-03-28');
  });
  it('hecha tarde, cuenta desde la que tocaba; si se pasaron varias, desde la última', () => {
    expect(cuentaDesde(p, '2027-03-10')).toBe('2027-02-28');
    expect(cuentaDesde(p, '2027-05-02')).toBe('2027-04-30');
    // Hecha antes de tiempo, también.
    expect(cuentaDesde(p, '2027-02-20')).toBe('2027-02-28');
    expect(cuentaDesde(mensual, '2027-03-10')).toBe('2027-03-10');
  });
});

it('calcula qué día llegará a unas horas', () => {
  // Faltan 100 h a 8 h al día: 12,5 días, el 13.º.
  expect(diaDeHoras(600, 500, 8, '2027-01-01')).toBe('2027-01-14');
  expect(diaDeHoras(600, 500, 0, '2027-01-01')).toBeNull();
  expect(diaDeHoras(600, 601, 0, '2027-01-01')).toBe('2027-01-01');
});

it('dice qué ha cambiado, sin enseñar números internos', () => {
  const antes = { titulo: 'Engrase', frecuencia_valor: 1, frecuencia_tipo: 'meses', gama_id: null, fija: 0 };
  expect(cambiosDe(antes, antes)).toBe('');
  expect(cambiosDe(antes, { ...antes, frecuencia_valor: 2, gama_id: 7, fija: 1 })).toBe(
    'Gama. Cada cuánto: de 1 meses a 2 meses. Fecha fija: de no a sí',
  );
});
