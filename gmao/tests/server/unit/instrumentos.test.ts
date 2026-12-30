import { describe, expect, it } from 'vitest';
import {
  type Actuacion,
  type Aparato,
  aptitud,
  dudaDesde,
  enDuda,
  sumarMeses,
} from '../../../apps/server/src/features/instrumentos/domain/aptitud.ts';
import { decidir, decidirPunto, errorDe } from '../../../apps/server/src/features/instrumentos/domain/decision.ts';

const p = (referencia: number, indicacion: number, incertidumbre: number | null = null) => ({
  ...{ referencia, indicacion, incertidumbre },
});

// Valores hechos a mano: patrón de 10 mm, error permitido 0,02 mm.
describe('decidir si mide bien (JCGM 106:2012, ILAC-G8:09/2019)', () => {
  it('el error es lo que marca menos lo que tenía que marcar', () => {
    expect(errorDe(p(10, 10.02))).toBe(0.02);
    expect(errorDe(p(25, 24.99))).toBe(-0.01);
  });

  it('simple: justo en el límite vale; un poco más, no', () => {
    expect(decidirPunto(p(10, 10.02), 0.02, 'simple')).toBe('conforme');
    expect(decidirPunto(p(10, 9.98), 0.02, 'simple')).toBe('conforme');
    expect(decidirPunto(p(10, 10.021), 0.02, 'simple')).toBe('no_conforme');
  });

  it('con guarda: 0,015 + 0,005 vale; 0,018 ± 0,005 no se puede decidir; 0,026 − 0,005 no vale', () => {
    expect(decidirPunto(p(10, 10.015, 0.005), 0.02, 'guarda')).toBe('conforme');
    expect(decidirPunto(p(10, 10.018, 0.005), 0.02, 'guarda')).toBe('indeterminado');
    expect(decidirPunto(p(10, 10.025, 0.005), 0.02, 'guarda')).toBe('indeterminado');
    expect(decidirPunto(p(10, 10.026, 0.005), 0.02, 'guarda')).toBe('no_conforme');
    expect(decidirPunto(p(10, 10), 0.02, 'guarda')).toBe('indeterminado');
  });

  it('manda el peor de los puntos', () => {
    expect(decidir([], 0.02, 'simple')).toBeNull();
    expect(decidir([p(0, 0), p(10, 10.05)], 0.02, 'simple')).toBe('no_conforme');
    expect(decidir([p(0, 0, 0.001), p(10, 10.018, 0.005)], 0.02, 'guarda')).toBe('indeterminado');
  });
});

const aparato: Aparato = { estado: 'en_uso', restriccion: '', error_maximo: 0.02, regla: 'simple' };
let n = 0;
const acto = (tipo: Actuacion['tipo'], fecha: string, r: Actuacion['resultado'] = 'conforme', b = {}): Actuacion => ({
  ...{ id: ++n, tipo, fecha, error_maximo: 0.02, regla: 'simple', resultado: r, resultado_antes: r },
  vence: tipo === 'calibracion' && r === 'conforme' ? sumarMeses(fecha, 12) : null,
  ...b,
});
const estado = (xs: Actuacion[], dia: string, x: Partial<Aparato> = {}) =>
  aptitud({ ...aparato, ...x }, xs, dia).aptitud;

describe('si se puede medir con él un día', () => {
  const cal = acto('calibracion', '2026-01-31');

  it('desde que se calibra hasta que caduca, los dos días incluidos', () => {
    expect(cal.vence).toBe('2027-01-31');
    expect(estado([cal], '2026-01-30')).toBe('pendiente');
    expect(estado([cal], '2026-01-31')).toBe('apto');
    expect(estado([cal], '2027-01-31')).toBe('apto');
    expect(estado([cal], '2027-02-01')).toBe('vencido');
  });

  it('una comprobación buena no alarga el plazo ni arregla una mala; un ajuste pide calibrar', () => {
    expect(estado([cal, acto('verificacion', '2026-12-01')], '2027-02-01')).toBe('vencido');
    const mala = acto('verificacion', '2026-06-01', 'no_conforme');
    expect(estado([cal, mala], '2026-06-01')).toBe('no_apto');
    expect(estado([cal, mala, acto('verificacion', '2026-06-02')], '2026-06-02')).toBe('no_apto');
    expect(estado([cal, mala, acto('calibracion', '2026-06-03')], '2026-06-03')).toBe('apto');
    expect(estado([cal, acto('ajuste', '2026-07-01', null)], '2026-07-01')).toBe('pendiente');
    expect(estado([acto('calibracion', '2026-07-01', 'indeterminado')], '2026-07-02')).toBe('pendiente');
  });

  it('cuenta lo que dice la ficha: límites, estado y si ha cambiado el error permitido', () => {
    const dia = '2026-03-01';
    expect(estado([cal], dia, { restriccion: 'Solo para acero' })).toBe('restringido');
    expect(estado([cal], dia, { error_maximo: 0.01 })).toBe('pendiente');
    expect(estado([cal], dia, { regla: 'guarda' })).toBe('pendiente');
    expect(estado([cal], dia, { estado: 'fuera_servicio' })).toBe('fuera_servicio');
  });

  it('lo que se midió desde la última vez que salió bien queda en duda', () => {
    const comprobada = acto('verificacion', '2026-05-01');
    const mala = acto('calibracion', '2026-09-01', 'conforme', { resultado_antes: 'no_conforme' });
    expect(dudaDesde([cal, comprobada, mala], mala)).toBe('2026-05-01');
    expect(dudaDesde([mala], mala)).toBeNull();
    expect(enDuda([cal, comprobada, mala], '2026-08-01')?.id).toBe(mala.id);
    expect(enDuda([cal, comprobada, mala], '2026-04-01')).toBeNull();
    expect(enDuda([cal, comprobada, mala], '2026-09-02')).toBeNull();
  });

  it('sumar meses no se pasa al mes siguiente', () => {
    expect(sumarMeses('2026-01-31', 1)).toBe('2026-02-28');
    expect(sumarMeses('2027-08-31', 6)).toBe('2028-02-29');
    expect(sumarMeses('2026-12-15', 1)).toBe('2027-01-15');
  });
});
