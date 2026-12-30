import { describe, expect, it } from 'vitest';
import {
  aTiempo,
  diasHasta,
  frecuenciaTexto,
  grupoDe,
  mesesDelAnio,
  nombreMes,
  porMaquina,
  porVencimiento,
  relativo,
  type PlanFechas,
} from '#lib/features/preventivo/planes.ts';

const plan = (p: Partial<PlanFechas>): PlanFechas => ({
  activo: 1,
  frecuencia_tipo: 'meses',
  frecuencia_valor: 1,
  proxima_fecha: null,
  vencido: false,
  ...p,
});

describe('vencimiento de los planes', () => {
  it('cuenta los días hasta la próxima y los dice en corto', () => {
    // Del 20 al 11 de diciembre van 9 días hacia atrás.
    expect(diasHasta('2026-12-11', '2026-12-20')).toBe(-9);
    expect(relativo('2026-12-11', '2026-12-20')).toBe('hace 9 d');
    expect(relativo('2026-12-20', '2026-12-20')).toBe('hoy');
    // Cruza el cambio de año: 20 dic → 2 ene son 11 + 2 = 13 días.
    expect(relativo('2027-01-02', '2026-12-20')).toBe('en 13 d');
  });

  it('agrupa por vencido, 7 días, 28 días y más adelante', () => {
    const hoy = '2026-12-20';
    expect(grupoDe(plan({ vencido: true, proxima_fecha: '2026-12-11' }), hoy)).toBe('vencidos');
    expect(grupoDe(plan({ proxima_fecha: '2026-12-27' }), hoy)).toBe('semana'); // 7 días
    expect(grupoDe(plan({ proxima_fecha: '2026-12-28' }), hoy)).toBe('mes'); // 8 días
    expect(grupoDe(plan({ proxima_fecha: '2027-01-17' }), hoy)).toBe('mes'); // 11 + 17 = 28 días
    expect(grupoDe(plan({ proxima_fecha: '2027-01-18' }), hoy)).toBe('adelante'); // 29 días
    expect(grupoDe(plan({ frecuencia_tipo: 'horas' }), hoy)).toBe('adelante');
    expect(grupoDe(plan({ activo: 0, vencido: false, proxima_fecha: '2026-12-21' }), hoy)).toBe('sin_uso');
  });
});

describe('agrupar', () => {
  it('por vencimiento, sin grupos vacíos y por fecha dentro de cada uno', () => {
    const g = porVencimiento(
      [
        plan({ proxima_fecha: '2026-12-26' }),
        plan({ proxima_fecha: '2026-12-22' }),
        plan({ proxima_fecha: '2027-03-01' }),
      ],
      '2026-12-20',
    );
    expect(g.map((x) => x.clave)).toEqual(['semana', 'adelante']);
    expect(g[0]!.planes.map((p) => p.proxima_fecha)).toEqual(['2026-12-22', '2026-12-26']);
  });

  it('por máquina, en el orden en que llegan', () => {
    const g = porMaquina([{ activo_id: 3 }, { activo_id: 1 }, { activo_id: 3 }]);
    expect(g.map((x) => x.length)).toEqual([2, 1]);
  });
});

describe('plan anual', () => {
  it('un plan mensual del día 31 cae una vez cada mes, también en febrero', () => {
    const m = mesesDelAnio(plan({ proxima_fecha: '2026-01-31' }), 2026, '2026-01-01');
    expect(m.map((x) => x.previstas)).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]);
  });

  it('un plan semanal que empieza el 22 de diciembre cae dos veces ese mes (22 y 29)', () => {
    const m = mesesDelAnio(
      plan({ frecuencia_tipo: 'dias', frecuencia_valor: 7, proxima_fecha: '2026-12-22' }),
      2026,
      '2026-12-20',
    );
    expect(m[11]).toEqual({ hechas: 0, previstas: 2, vencida: false });
    expect(m.slice(0, 11).every((x) => x.previstas === 0)).toBe(true);
  });

  it('marca las hechas del año y la vencida sin hacer', () => {
    // Trimestral: se hizo en marzo, junio y septiembre; tocaba el 11 de diciembre y no se ha hecho.
    const m = mesesDelAnio(
      plan({
        frecuencia_valor: 3,
        proxima_fecha: '2026-12-11',
        vencido: true,
        hechas: ['2025-12-01', '2026-03-10', '2026-06-11', '2026-09-11'],
      }),
      2026,
      '2026-12-20',
    );
    expect(m.map((x) => x.hechas)).toEqual([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0]);
    expect(m[11]).toEqual({ hechas: 0, previstas: 0, vencida: true });
  });

  it('los planes por horas de uso solo enseñan las hechas', () => {
    const m = mesesDelAnio(
      plan({ frecuencia_tipo: 'horas', frecuencia_valor: 500, hechas: ['2026-02-03'] }),
      2026,
      '2026-12-20',
    );
    expect(m[1]!.hechas).toBe(1);
    expect(m.reduce((s, x) => s + x.previstas, 0)).toBe(0);
  });
});

describe('frecuencia en palabras', () => {
  it('dice la frecuencia como se habla', () => {
    expect(frecuenciaTexto({ frecuencia_tipo: 'dias', frecuencia_valor: 7 })).toBe('cada 7 días');
    expect(frecuenciaTexto({ frecuencia_tipo: 'meses', frecuencia_valor: 1 })).toBe('cada mes');
    expect(frecuenciaTexto({ frecuencia_tipo: 'meses', frecuencia_valor: 12 })).toBe('cada año');
    expect(frecuenciaTexto({ frecuencia_tipo: 'horas', frecuencia_valor: 1500 })).toBe('cada 1500 h de uso');
  });
});

describe('la ficha de un plan', () => {
  it('dice las dos cuentas cuando lleva fecha y horas', () => {
    expect(frecuenciaTexto({ frecuencia_tipo: 'meses', frecuencia_valor: 6, cada_horas: 1500 })).toMatch(
      /^cada 6 meses o 1\.?500 h$/,
    );
  });
  it('cuenta las hechas a tiempo, sin las abiertas ni las canceladas', () => {
    const o = (estado: string, hecha: string | null, limite: string | null) => ({ estado, hecha, limite });
    expect(
      aTiempo([
        o('cerrada', '2027-01-05', '2027-01-05'),
        o('terminada', '2027-02-06', '2027-02-05'),
        o('en_curso', null, '2027-03-05'),
        o('cancelada', '2027-04-01', '2027-04-05'),
        o('cerrada', '2026-01-01', null),
      ]),
    ).toEqual({ total: 2, bien: 1 });
  });
});

it('dice el mes de la previsión', () => {
  expect(nombreMes('2027-01')).toBe('Enero de 2027');
  expect(nombreMes('2026-12', true)).toBe('dic');
});
