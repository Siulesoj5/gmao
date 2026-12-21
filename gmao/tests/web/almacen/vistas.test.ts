import { describe, expect, it } from 'vitest';
import {
  barraExistencias,
  conRetraso,
  conSigno,
  diaMes,
  diasDesde,
  grupoExistencias,
  historiaExistencias,
  nombreCorto,
  nombreDia,
  porDia,
  semanasHastaAgotarse,
} from '#lib/features/almacen/vistas.ts';

describe('repuestos por existencias', () => {
  it('lo que ya está pedido va a «en camino» aunque esté bajo el punto de pedido', () => {
    expect(grupoExistencias({ activo: true, a_pedir: true, en_camino: 0 })).toBe('pedir');
    expect(grupoExistencias({ activo: true, a_pedir: true, en_camino: 20 })).toBe('camino');
    expect(grupoExistencias({ activo: true, a_pedir: false })).toBe('ok');
    expect(grupoExistencias({ activo: false, a_pedir: true, en_camino: 5 })).toBe('baja');
  });

  it('la barra llega al stock máximo y marca el punto de pedido', () => {
    // 1 ud con punto 4 y máximo 10: 1/10 lleno, marca en 4/10.
    expect(barraExistencias({ existencias: 1, punto_efectivo: 4, stock_maximo: 10 })).toEqual({
      lleno: 0.1,
      marca: 0.4,
    });
    // Sin máximo, la escala es el doble del punto (2 × 2 = 4); con 6,5 kg la escala crece a 6,5.
    expect(barraExistencias({ existencias: 1, punto_efectivo: 2, stock_maximo: null })).toEqual({
      lleno: 0.25,
      marca: 0.5,
    });
    expect(barraExistencias({ existencias: 6.5, punto_efectivo: 2, stock_maximo: null }).lleno).toBe(1);
  });
});

describe('pedidos', () => {
  it('llega tarde si se envió, no ha llegado y pasó la fecha prevista', () => {
    expect(conRetraso({ estado: 'pedido', fecha_prevista: '2026-12-18' }, '2026-12-21')).toBe(true);
    expect(conRetraso({ estado: 'parcial', fecha_prevista: '2026-12-21' }, '2026-12-21')).toBe(false);
    expect(conRetraso({ estado: 'recibido', fecha_prevista: '2026-12-18' }, '2026-12-21')).toBe(false);
    expect(conRetraso({ estado: 'pedido', fecha_prevista: null }, '2026-12-21')).toBe(false);
  });

  it('escribe el día con el mes corto', () => {
    expect(diaMes('2026-12-23')).toBe('23 dic');
    expect(diaMes('2027-01-05')).toBe('5 ene');
  });
});

describe('movimientos por día', () => {
  it('nombra hoy, ayer, los días de esta semana y los anteriores con su fecha', () => {
    // El 21/12/2026 es lunes: el 17 es jueves y el 10, jueves de la semana anterior.
    expect(nombreDia('2026-12-21', '2026-12-21')).toBe('Hoy');
    expect(nombreDia('2026-12-20', '2026-12-21')).toBe('Ayer');
    expect(nombreDia('2026-12-17', '2026-12-21')).toBe('Jueves 17');
    expect(nombreDia('2026-12-10', '2026-12-21')).toBe('Jueves 10 dic');
  });

  it('agrupa del más reciente al más antiguo', () => {
    const g = porDia(
      [
        { id: 1, creado: '2026-12-17 10:10:00' },
        { id: 2, creado: '2026-12-21 09:42:00' },
        { id: 3, creado: '2026-12-21 08:15:00' },
      ],
      '2026-12-21',
    );
    expect(g.map((x) => [x.nombre, x.elementos.map((m) => m.id)])).toEqual([
      ['Hoy', [2, 3]],
      ['Jueves 17', [1]],
    ]);
  });
});

describe('historia de las existencias', () => {
  it('deshace los movimientos desde las existencias de hoy', () => {
    // Hoy hay 5 y hoy salieron 2: ayer al cerrar había 5 - (-2) = 7. Ayer entraron 4 y un recuento quitó 1 (+3):
    // anteayer al cerrar había 7 - 3 = 4.
    const h = historiaExistencias(
      5,
      [
        { creado: '2026-12-21 09:00:00', cantidad: -2 },
        { creado: '2026-12-20 11:00:00', cantidad: 4 },
        { creado: '2026-12-20 16:00:00', cantidad: -1 },
      ],
      '2026-12-21',
      3,
    );
    expect(h).toEqual([
      { dia: '2026-12-19', cantidad: 4 },
      { dia: '2026-12-20', cantidad: 7 },
      { dia: '2026-12-21', cantidad: 5 },
    ]);
  });
});

describe('ficha de repuesto', () => {
  it('cuenta las semanas que duran las existencias al consumo del último año', () => {
    // 11 ud en 12 meses son 11/52 = 0,2115 ud por semana; 2 ud duran 2 / 0,2115 = 9,45 semanas.
    expect(semanasHastaAgotarse(2, 11)).toBeCloseTo(9.4545, 3);
    expect(semanasHastaAgotarse(0, 11)).toBe(0);
    expect(semanasHastaAgotarse(5, 0)).toBeNull();
  });

  it('escribe las cantidades con su signo y acorta los nombres', () => {
    expect(conSigno(60)).toBe('+60');
    expect(conSigno(-0.2)).toBe('−0,2');
    expect(conSigno(0)).toBe('0');
    expect(nombreCorto('Marta Ibáñez Soler')).toBe('Marta I.');
    expect(nombreCorto('Admin')).toBe('Admin');
  });
});

describe('días de historia', () => {
  it('cuenta el primer día y hoy, y nunca menos de dos', () => {
    // Del 1 al 21 de diciembre van 21 días contando los dos.
    expect(diasDesde('2026-12-01 09:00:00', '2026-12-21')).toBe(21);
    expect(diasDesde('2026-12-21 09:00:00', '2026-12-21')).toBe(2);
  });
});
