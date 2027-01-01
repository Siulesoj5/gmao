import { describe, expect, it } from 'vitest';
import {
  estadoPunto,
  fechaAlarma,
  nivel,
  sinMedirDesde,
  ordenNecesaria,
  type PuntoCondicion,
  tendencia,
} from '../../../apps/server/src/features/preventivo/domain/condicion.ts';

const vibracion: PuntoCondicion = {
  sentido: 'sube',
  valor_alerta: 2.8,
  valor_alarma: 4.5,
  frecuencia_dias: 30,
  antelacion_dias: 30,
};

describe('niveles de alerta y alarma (ISO 17359:2018)', () => {
  it('cuando empeora al subir', () => {
    expect(nivel(vibracion, null)).toBe('sin_datos');
    expect(nivel(vibracion, 1.2)).toBe('normal');
    expect(nivel(vibracion, 2.8)).toBe('alerta');
    expect(nivel(vibracion, 4.5)).toBe('alarma');
  });

  it('cuando empeora al bajar (resistencia de aislamiento)', () => {
    const aislamiento = { ...vibracion, sentido: 'baja' as const, valor_alerta: 10, valor_alarma: 1 };
    expect(nivel(aislamiento, 50)).toBe('normal');
    expect(nivel(aislamiento, 8)).toBe('alerta');
    expect(nivel(aislamiento, 0.8)).toBe('alarma');
  });
});

describe('tendencia por mínimos cuadrados', () => {
  it('tres puntos en línea: 2,0 / 2,5 / 3,0 a los 0, 10 y 20 días → a = 2, b = 0,05 al día', () => {
    const r = tendencia([
      { fecha: '2026-01-01', valor: 2 },
      { fecha: '2026-01-11', valor: 2.5 },
      { fecha: '2026-01-21', valor: 3 },
    ]);
    expect(r!.origen).toBe('2026-01-01');
    expect(r!.a).toBeCloseTo(2, 10);
    expect(r!.b).toBeCloseTo(0.05, 10);
    // Alarma 4,5: x = (4,5 − 2) / 0,05 = 50 días → 2026-02-20.
    expect(fechaAlarma(vibracion, r)).toBe('2026-02-20');
  });

  it('con ruido: x = 0, 10, 20, 30 e y = 1, 2, 2, 3', () => {
    // x̄ = 15, ȳ = 2; Σ(x−x̄)(y−ȳ) = 15 + 0 + 0 + 15 = 30; Σ(x−x̄)² = 225 + 25 + 25 + 225 = 500.
    // b = 30 / 500 = 0,06; a = 2 − 0,06·15 = 1,1. Con alarma 4,1: x = 3 / 0,06 = 50 días.
    const r = tendencia([
      { fecha: '2026-03-01', valor: 1 },
      { fecha: '2026-03-11', valor: 2 },
      { fecha: '2026-03-21', valor: 2 },
      { fecha: '2026-03-31', valor: 3 },
    ]);
    expect(r!.b).toBeCloseTo(0.06, 10);
    expect(r!.a).toBeCloseTo(1.1, 10);
    expect(fechaAlarma({ ...vibracion, valor_alarma: 4.1 }, r)).toBe('2026-04-20');
  });

  it('el orden en que llegan las medidas no importa', () => {
    const a = tendencia([
      { fecha: '2026-01-21', valor: 3 },
      { fecha: '2026-01-01', valor: 2 },
      { fecha: '2026-01-11', valor: 2.5 },
    ]);
    expect(a!.b).toBeCloseTo(0.05, 10);
  });

  it('sin 3 medidas, o todas el mismo día, no hay tendencia', () => {
    expect(tendencia([{ fecha: '2026-01-01', valor: 2 }])).toBeNull();
    expect(
      tendencia([
        { fecha: '2026-01-01', valor: 2 },
        { fecha: '2026-01-01', valor: 3 },
        { fecha: '2026-01-01', valor: 4 },
      ]),
    ).toBeNull();
  });

  it('si la tendencia mejora o es plana, no hay fecha de alarma', () => {
    const baja = tendencia([
      { fecha: '2026-01-01', valor: 3 },
      { fecha: '2026-01-11', valor: 2.5 },
      { fecha: '2026-01-21', valor: 2 },
    ]);
    expect(fechaAlarma(vibracion, baja)).toBeNull();
  });
});

describe('estado del punto y orden que hay que generar', () => {
  const lecturas = [
    { fecha: '2026-01-01', valor: 2 },
    { fecha: '2026-01-11', valor: 2.5 },
    { fecha: '2026-01-21', valor: 3 },
  ];

  it('última medida, próxima medida y si toca medir', () => {
    const e = estadoPunto(vibracion, lecturas, '2026-01-25');
    expect(e).toMatchObject({
      ultima_fecha: '2026-01-21',
      ultimo_valor: 3,
      nivel: 'alerta',
      pendiente_dia: 0.05,
      fecha_alarma_prevista: '2026-02-20',
      proxima_medida: '2026-02-20',
      toca_medir: false,
    });
    expect(estadoPunto(vibracion, lecturas, '2026-02-20').toca_medir).toBe(true);
    expect(estadoPunto(vibracion, [], '2026-02-20')).toMatchObject({ nivel: 'sin_datos', toca_medir: true });
  });

  it('avisa de que no llegan medidas pasado otro periodo entero, con 30 días como mucho', () => {
    // Cada 7 días: del 1 al 8 toca, y otros 7 hasta el 15.
    expect(sinMedirDesde('2026-01-01', 7, '2026-01-15')).toBeNull();
    expect(sinMedirDesde('2026-01-01', 7, '2026-01-16')).toBe('2026-01-01');
    // Una vez al año: 365 + 30 = 395 días después del 1 de enero de 2026 es el 31 de enero de 2027.
    expect(sinMedirDesde('2026-01-01', 365, '2027-01-31')).toBeNull();
    expect(sinMedirDesde('2026-01-01', 365, '2027-02-01')).toBe('2026-01-01');
  });

  it('predictiva si la alarma prevista cae dentro de la antelación (30 días); si no, nada', () => {
    // Hoy 21-01: 21-01 + 30 = 20-02, justo la fecha prevista.
    expect(ordenNecesaria(vibracion, estadoPunto(vibracion, lecturas, '2026-01-21'), '2026-01-21')).toBe('predictivo');
    const corta = { ...vibracion, antelacion_dias: 10 };
    expect(ordenNecesaria(corta, estadoPunto(corta, lecturas, '2026-01-21'), '2026-01-21')).toBeNull();
  });

  it('condicional si la última medida ya está en alarma', () => {
    const e = estadoPunto(vibracion, [...lecturas, { fecha: '2026-01-28', valor: 4.6 }], '2026-01-28');
    expect(ordenNecesaria(vibracion, e, '2026-01-28')).toBe('condicional');
  });
});

describe('límites por los dos lados y alarma confirmada', () => {
  // Una presión de 6 bar: alerta a 5 y 7, alarma a 4 y 8.
  const presion: PuntoCondicion = {
    ...{ sentido: 'sube', valor_alerta: 7, valor_alarma: 8, alerta_contraria: 5, alarma_contraria: 4 },
    ...{ frecuencia_dias: 7, antelacion_dias: 10 },
  };

  it('es malo por arriba y por abajo', () => {
    expect([3.9, 4, 4.5, 5, 6, 7, 7.9, 8].map((v) => nivel(presion, v))).toEqual([
      ...['alarma', 'alarma', 'alerta', 'alerta', 'normal', 'alerta', 'alerta', 'alarma'],
    ]);
    // Si empeora al bajar, el otro lado es por arriba.
    const aislamiento: PuntoCondicion = { ...presion, sentido: 'baja', valor_alerta: 5, valor_alarma: 4 };
    const alReves = { ...aislamiento, alerta_contraria: 7, alarma_contraria: 8 };
    expect([4, 6, 8].map((v) => nivel(alReves, v))).toEqual(['alarma', 'normal', 'alarma']);
  });

  it('la tendencia también avisa si va hacia el otro lado', () => {
    // Baja 0,1 al día desde 6: llega a 4 a los 20 días.
    const baja = [
      { fecha: '2026-01-01', valor: 6 },
      { fecha: '2026-01-06', valor: 5.5 },
      { fecha: '2026-01-11', valor: 5 },
    ];
    expect(estadoPunto(presion, baja, '2026-01-11').fecha_alarma_prevista).toBe('2026-01-21');
    expect(estadoPunto({ ...presion, alarma_contraria: null }, baja, '2026-01-11').fecha_alarma_prevista).toBeNull();
  });

  it('con tres medidas para confirmar, una suelta en alarma no crea la orden', () => {
    const tres = { ...presion, muestras: 3 };
    const que = (...valores: number[]) => {
      const e = estadoPunto(
        tres,
        valores.map((valor, i) => ({ fecha: `2026-01-0${i + 1}`, valor })),
        '2026-01-09',
      );
      return [e.nivel, e.por_confirmar, ordenNecesaria(tres, e, '2026-01-09')];
    };
    expect(que(6, 9)).toEqual(['alarma', 2, null]);
    expect(que(9, 6, 9, 9)).toEqual(['alarma', 1, null]);
    expect(que(9, 9, 9)).toEqual(['alarma', 0, 'condicional']);
    expect(que(9, 9, 6)[0]).toBe('normal');
  });
});
