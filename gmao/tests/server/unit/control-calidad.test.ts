import { describe, expect, it } from 'vitest';
import {
  type Caracteristica,
  completarMuestreo,
  elegirPiezas,
  etapasDe,
  fallaEnEtapas,
  evaluar,
  resumir,
  repartir,
} from '../../../apps/server/src/features/calidad/domain/control.ts';

const base: Caracteristica = {
  ...{ clave: 'd', nombre: 'Diámetro', tipo: 'numero', critica: false, metodo: '', magnitud: null, unidad: 'mm' },
  ...{ nominal: 40, min: 39.984, max: 40, min_incluido: true, max_incluido: true, regla: 'simple' },
  ...{ exige_aparato: false, opciones: [], buenas: [] },
};
const mide = (c: Partial<Caracteristica>, valor: number | null, incertidumbre: number | null = null) =>
  evaluar({ ...base, ...c }, { valor, texto: '', incertidumbre });

describe('si una medida vale', () => {
  // Eje 40 h6 (ISO 286-2): de 39,984 a 40,000 mm.
  it('dentro, en el límite y fuera, sin redondear', () => {
    expect(mide({}, 39.99)).toBe('conforme');
    expect(mide({}, 40)).toBe('conforme');
    expect(mide({}, 40.0001)).toBe('no_conforme');
    expect(mide({}, 39.9839)).toBe('no_conforme');
    expect(mide({ max_incluido: false }, 40)).toBe('no_conforme');
    expect(mide({ min: null, max: 0.3 }, 0.1 + 0.2)).toBe('conforme');
  });
  it('un solo límite, y el cero no es lo mismo que no medir', () => {
    expect(mide({ min: null, max: 5 }, 0)).toBe('conforme');
    expect(mide({ min: 5, max: null }, 0)).toBe('no_conforme');
    expect(mide({ min: null, max: 5 }, null)).toBe('indeterminado');
  });
  // Con U = 0,003 se acepta de 39,987 a 39,997 y se rechaza por debajo de 39,981 y por encima de 40,003.
  it.each([
    [39.987, 'conforme'],
    [39.997, 'conforme'],
    [39.998, 'indeterminado'],
    [40.003, 'indeterminado'],
    [40.004, 'no_conforme'],
    [39.98, 'no_conforme'],
  ])('con la incertidumbre, %s es %s (JCGM 106:2012, 8.3)', (x, r) => {
    expect(mide({ regla: 'guarda' }, x, 0.003)).toBe(r);
  });
  it('si hace falta la incertidumbre y no se dice, no se puede decidir', () => {
    expect(mide({ regla: 'guarda' }, 39.99)).toBe('indeterminado');
  });
  it('sí o no, y listas', () => {
    expect(mide({ tipo: 'si_no' }, 0)).toBe('no_conforme');
    const lista = { ...base, tipo: 'lista' as const, opciones: ['Liso', 'Rayado'], buenas: ['Liso'] };
    expect(evaluar(lista, { valor: null, texto: 'Rayado', incertidumbre: null })).toBe('no_conforme');
    expect(evaluar(lista, { valor: null, texto: 'Liso', incertidumbre: null })).toBe('conforme');
  });
});

describe('la muestra', () => {
  const tabla = completarMuestreo({
    modo: 'tabla' as const,
    filas: [
      { hasta: 50, n: 8, ac: 0 },
      { hasta: 500, n: 50, ac: 2 },
    ],
  });
  it('sale de la fila de esa cantidad, y si se miran todas no se admite ninguna mala', () => {
    expect(etapasDe(tabla, 50)).toEqual([{ n: 8, ac: 0, re: 1 }]);
    expect(etapasDe(tabla, 51)).toEqual([{ n: 50, ac: 2, re: 3 }]);
    expect(etapasDe(tabla, 501)).toBeNull();
    expect(etapasDe(tabla, 5)).toEqual([{ n: 5, ac: 0, re: 1 }]);
    expect(etapasDe(completarMuestreo({ modo: 'fija', filas: [{ hasta: null, n: 10, ac: 1 }] }), 10)).toEqual([
      { n: 10, ac: 0, re: 1 },
    ]);
    expect(etapasDe(completarMuestreo({ modo: 'todo', filas: [] }), 2.5)).toEqual([{ n: 3, ac: 0, re: 1 }]);
  });
  it('las piezas son distintas, están entre las que hay y salen igual con la misma semilla', () => {
    const p = elegirPiezas(500, 50, 1234);
    expect(new Set(p).size).toBe(50);
    expect(Math.min(...p)).toBeGreaterThanOrEqual(1);
    expect(Math.max(...p)).toBeLessThanOrEqual(500);
    expect(elegirPiezas(500, 50, 1234)).toEqual(p);
    expect(elegirPiezas(500, 50, 1235)).not.toEqual(p);
    expect(elegirPiezas(4, 4, 7)).toEqual([1, 2, 3, 4]);
  });
  it('todas las piezas tienen las mismas posibilidades', () => {
    const veces = Array<number>(10).fill(0);
    for (let s = 0; s < 10_000; s++) for (const p of elegirPiezas(10, 3, s)) veces[p - 1]!++;
    // Se esperan 3000 por pieza, con una desviación típica de √(10 000 · 0,3 · 0,7) ≈ 46.
    for (const v of veces) expect(Math.abs(v - 3000)).toBeLessThan(46 * 5);
  });
});

describe('qué sale del conjunto', () => {
  const cs = [
    { clave: 'd', critica: false },
    { clave: 'g', critica: true },
  ];
  const m = (pieza: number, d: 'conforme' | 'no_conforme' | 'indeterminado', g: typeof d = 'conforme') => [
    { pieza, clave: 'd', resultado: d },
    { pieza, clave: 'g', resultado: g },
  ];
  const admite = (ac: number) => ({ ac, re: ac + 1, cuenta: 'piezas' as const });
  it('se admiten hasta Ac piezas malas; una crítica mal no se admite nunca', () => {
    expect(
      resumir(cs, [1, 2, 3], admite(1), [...m(1, 'no_conforme'), ...m(2, 'conforme'), ...m(3, 'conforme')]),
    ).toEqual({
      ...{ resultado: 'conforme', faltan: 0, malas: 1, dudosas: 0, sigue: false },
    });
    expect(resumir(cs, [1, 2], admite(0), [...m(1, 'no_conforme'), ...m(2, 'conforme')]).resultado).toBe('no_conforme');
    expect(resumir(cs, [1, 2], admite(5), [...m(1, 'conforme', 'no_conforme'), ...m(2, 'conforme')]).resultado).toBe(
      'no_conforme',
    );
  });
  it('si falta algo no se sabe, salvo que ya haya demasiadas malas', () => {
    expect(resumir(cs, [1, 2], admite(0), m(1, 'conforme'))).toMatchObject({ resultado: null, faltan: 2 });
    expect(resumir(cs, [1, 2], admite(0), m(1, 'no_conforme'))).toMatchObject({ resultado: 'no_conforme', faltan: 2 });
  });
  it('las dudosas cuentan como malas posibles', () => {
    expect(resumir(cs, [1, 2], admite(0), [...m(1, 'indeterminado'), ...m(2, 'conforme')]).resultado).toBe(
      'indeterminado',
    );
    expect(resumir(cs, [1, 2], admite(1), [...m(1, 'indeterminado'), ...m(2, 'conforme')]).resultado).toBe('conforme');
  });
  it('entre aceptar y rechazar hay que mirar más, si está todo medido', () => {
    const doble = { ac: 0, re: 2, cuenta: 'piezas' as const };
    expect(resumir(cs, [1, 2], doble, [...m(1, 'no_conforme'), ...m(2, 'conforme')])).toMatchObject({
      ...{ resultado: null, faltan: 0, sigue: true },
    });
    expect(resumir(cs, [1, 2], doble, m(1, 'no_conforme'))).toMatchObject({ resultado: null, faltan: 2, sigue: false });
    // Con una dudosa podrían ser 2 malas y rechazarse: no se sabe si hay que seguir.
    expect(resumir(cs, [1, 2], doble, [...m(1, 'no_conforme'), ...m(2, 'indeterminado')])).toMatchObject({
      ...{ resultado: 'indeterminado', sigue: false },
    });
  });
  it('contando fallos, una pieza con dos cosas mal son dos', () => {
    const dos = [
      { clave: 'd', critica: false },
      { clave: 'g', critica: false },
    ];
    const medidas = m(1, 'no_conforme', 'no_conforme');
    expect(resumir(dos, [1], { ac: 1, re: 2, cuenta: 'fallos' }, medidas)).toMatchObject({
      resultado: 'no_conforme',
      malas: 2,
    });
    expect(resumir(dos, [1], { ac: 1, re: 2, cuenta: 'piezas' }, medidas)).toMatchObject({
      resultado: 'conforme',
      malas: 1,
    });
  });
});

describe('las tandas', () => {
  const doble = completarMuestreo({
    modo: 'fija',
    filas: [{ hasta: null, n: 5, ac: 0, re: 2, mas: [{ n: 5, ac: 1, re: 2 }] }],
  });
  it('si entre todas se miran todas las que hay, se miran de una vez y no se admite ninguna mal', () => {
    expect(etapasDe(doble, 11)).toHaveLength(2);
    expect(etapasDe(doble, 10)).toEqual([{ n: 10, ac: 0, re: 1 }]);
  });
  it('cada pieza sale en una sola tanda, y siempre las mismas; con una tanda, como antes', () => {
    const r = repartir(100, [{ n: 5 }, { n: 8 }, { n: 3 }], 77);
    expect(r.map((x) => x.length)).toEqual([5, 8, 3]);
    expect(new Set(r.flat()).size).toBe(16);
    expect(repartir(100, [{ n: 5 }, { n: 8 }, { n: 3 }], 77)).toEqual(r);
    expect(repartir(100, [{ n: 5 }], 77)).toEqual([elegirPiezas(100, 5, 77)]);
  });
  it('todas las piezas tienen la misma probabilidad de salir en la primera', () => {
    const veces = Array<number>(10).fill(0);
    for (let s = 0; s < 10_000; s++) for (const p of repartir(10, [{ n: 2 }, { n: 3 }], s)[0]!) veces[p - 1]!++;
    // Se esperan 2000 por pieza, con una desviación típica de √(10 000 · 0,2 · 0,8) = 40.
    for (const v of veces) expect(Math.abs(v - 2000)).toBeLessThan(40 * 5);
  });
  it('dice qué no cuadra', () => {
    expect(
      fallaEnEtapas([
        { n: 5, ac: 0, re: 2 },
        { n: 5, ac: 1, re: 2 },
      ]),
    ).toBeNull();
    expect(
      fallaEnEtapas([
        { n: 5, ac: 0, re: 1 },
        { n: 5, ac: 1, re: 2 },
      ]),
    ).toMatch(/mirar más/);
    expect(
      fallaEnEtapas([
        { n: 5, ac: 1, re: 3 },
        { n: 5, ac: 0, re: 1 },
      ]),
    ).toMatch(/no puede bajar/);
    expect(fallaEnEtapas([{ n: 5, ac: 1, re: 3 }])).toMatch(/última/);
  });
});
