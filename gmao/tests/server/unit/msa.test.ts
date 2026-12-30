import { describe, expect, it } from 'vitest';
import {
  colaF,
  colasT,
  type Medida,
  repetir,
  sesgo,
  t95,
} from '../../../apps/server/src/features/instrumentos/domain/msa.ts';

/** Diez piezas, tres personas y tres veces: los datos de ejemplo del manual de la AIAG. */
const AIAG = [
  [
    [0.29, -0.56, 1.34, 0.47, -0.8, 0.02, 0.59, -0.31, 2.26, -1.36],
    [0.41, -0.68, 1.17, 0.5, -0.92, -0.11, 0.75, -0.2, 1.99, -1.25],
    [0.64, -0.58, 1.27, 0.64, -0.84, -0.21, 0.66, -0.17, 2.01, -1.31],
  ],
  [
    [0.08, -0.47, 1.19, 0.01, -0.56, -0.2, 0.47, -0.63, 1.8, -1.68],
    [0.25, -1.22, 0.94, 1.03, -1.2, 0.22, 0.55, 0.08, 2.12, -1.62],
    [0.07, -0.68, 1.34, 0.2, -1.28, 0.06, 0.83, -0.34, 2.19, -1.5],
  ],
  [
    [0.04, -1.38, 0.88, 0.14, -1.46, -0.29, 0.02, -0.46, 1.77, -1.49],
    [-0.11, -1.13, 1.09, 0.2, -1.07, -0.67, 0.01, -0.56, 1.45, -1.77],
    [-0.15, -0.96, 0.67, 0.11, -1.45, -0.49, 0.21, -0.49, 1.87, -2.16],
  ],
];
const planas = (d: number[][][]): Medida[] =>
  d.flatMap((p, persona) =>
    p.flatMap((v, repeticion) => v.map((valor, pieza) => ({ persona, pieza, repeticion, valor }))),
  );

describe('repetir y cambiar de persona', () => {
  it('sale lo mismo que en el ejemplo del manual', () => {
    const r = repetir(planas(AIAG), { personas: 3, piezas: 10, repeticiones: 3 }, null)!;
    expect(r.repetibilidad).toBeCloseTo(0.19993, 5);
    expect(r.reproducibilidad).toBeCloseTo(0.22684, 5);
    expect(r.conjunta).toBeCloseTo(0.30237, 5);
    expect(r.piezas).toBeCloseTo(1.04233, 5);
    expect(r.sobre_total).toBeCloseTo(27.86, 2);
    expect(r).toMatchObject({ interaccion: 0, categorias: 4, veredicto: 'depende', pocos: false });
    expect(r.p_interaccion).toBeCloseTo(0.974, 3);
  });
  it('un caso pequeño, hecho a mano', () => {
    // Medias por pieza 10,5 y 20,5; por persona 15 y 16; al repetir, 1 de diferencia siempre menos en una.
    const d = [
      [
        [10, 20],
        [10, 20],
      ],
      [
        [11, 21],
        [11, 21],
      ],
    ];
    // Sin variación al repetir: SC personas = 4·(0,5²·2) = 2 con 1 g. l.; varianza entre personas = 2/4 = 0,5.
    // SC piezas = 4·(5²·2) = 200; varianza entre piezas = 200/4 = 50.
    const r = repetir(planas(d), { personas: 2, piezas: 2, repeticiones: 2 }, 60)!;
    expect(r.repetibilidad).toBe(0);
    expect(r.reproducibilidad).toBeCloseTo(Math.sqrt(0.5), 9);
    expect(r.piezas).toBeCloseTo(Math.sqrt(50), 9);
    expect(r.sobre_tolerancia).toBeCloseTo((600 * Math.sqrt(0.5)) / 60, 9);
    expect(r).toMatchObject({ categorias: 14, veredicto: 'bien', pocos: true });
  });
  it('si depende de quién mide qué, lo cuenta aparte', () => {
    const d = [
      [
        [10, 20],
        [10.1, 20.1],
      ],
      [
        [12, 18],
        [12.1, 18.1],
      ],
    ];
    // SC interacción = 2·(4·1²) = 8 con 1 g. l.; SC error = 4·0,005 = 0,02 con 4: 0,005. Varianza: (8 − 0,005)/2.
    const r = repetir(planas(d), { personas: 2, piezas: 2, repeticiones: 2 }, null)!;
    expect(r.interaccion).toBeCloseTo(Math.sqrt(3.9975), 6);
    expect(r.repetibilidad).toBeCloseTo(Math.sqrt(0.005), 6);
    expect(r.p_interaccion).toBeLessThan(0.001);
  });
  it('sin todas las medidas, o si no varía nada, no dice nada', () => {
    const ms = planas(AIAG);
    const forma = { personas: 3, piezas: 10, repeticiones: 3 };
    expect(repetir(ms.slice(1), forma, null)).toBeNull();
    expect(repetir([...ms.slice(1), ms[1]!], forma, null)).toBeNull();
    expect(
      repetir(
        ms.map((m) => ({ ...m, valor: 1 })),
        forma,
        null,
      ),
    ).toBeNull();
  });
});

describe('sesgo', () => {
  it('hecho a mano', () => {
    // Media 6,1; desviación √(0,1/4) = 0,158114; error 0,0707107; t = 0,1/0,0707107 = 1,41421; t95(4) = 2,776.
    const r = sesgo([5.9, 6, 6.1, 6.2, 6.3], 6)!;
    expect(r.sesgo).toBeCloseTo(0.1, 9);
    expect(r.t).toBeCloseTo(1.41421, 5);
    expect(r.hasta).toBeCloseTo(0.1 + 2.77645 * 0.0707107, 5);
    expect(r).toMatchObject({ veredicto: 'bien', pocos: true });
    expect(sesgo([5.9, 6, 6.1, 6.2, 6.3], 5.8)!.veredicto).toBe('mal');
  });
  it('si siempre marca lo mismo, o clava la referencia o se desvía', () => {
    expect(sesgo([6, 6, 6], 6)).toMatchObject({ t: null, p: 1, veredicto: 'bien' });
    expect(sesgo([6.1, 6.1, 6.1], 6)).toMatchObject({ t: null, p: 0, veredicto: 'mal' });
  });
});

it('las tablas de siempre: t de Student y F', () => {
  expect(t95(1)).toBeCloseTo(12.706, 3);
  expect(t95(10)).toBeCloseTo(2.228, 3);
  expect(t95(14)).toBeCloseTo(2.145, 3);
  expect(colasT(2.228, 10)).toBeCloseTo(0.05, 4);
  expect(colaF(4.96, 1, 10)).toBeCloseTo(0.05, 3);
  expect(colaF(3.33, 5, 10)).toBeCloseTo(0.05, 3);
});
