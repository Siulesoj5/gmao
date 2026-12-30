import { describe, expect, it } from 'vitest';
import { cuantasSeMiran, segunNorma } from '#lib/features/calidad/controles.ts';
import { aceptar, calidadCon, curva, type Etapa, metodo } from '#lib/features/calidad/curva.ts';

const una = (n: number, ac: number): Etapa[] => [{ n, ac, re: ac + 1 }];
const DOBLE: Etapa[] = [
  { n: 5, ac: 0, re: 2 },
  { n: 5, ac: 1, re: 2 },
];
describe('lo que deja pasar un plan', () => {
  it('binomial', () => {
    // 0,9⁵ = 0,59049; con n = 10 y Ac = 1: 0,9¹⁰ + 10 · 0,1 · 0,9⁹ = 0,34868 + 0,38742.
    expect(aceptar(una(5, 0), 0.1, 'binomial')).toBeCloseTo(0.59049, 8);
    expect(aceptar(una(10, 1), 0.1, 'binomial')).toBeCloseTo(0.7360989, 6);
    expect(aceptar(una(5, 0), 0, 'binomial')).toBe(1);
    expect(aceptar(una(5, 0), 1, 'binomial')).toBe(0);
  });
  it('hipergeométrica', () => {
    // De 10, con 2 malas, sacar 3 buenas: C(8,3) / C(10,3) = 56 / 120.
    expect(aceptar(una(3, 0), 0.2, 'hipergeometrica', 10)).toBeCloseTo(56 / 120, 8);
    // Doble de 2 y 2, con Ac 0 y 1: 28/45 de primeras; una mala, 16/45, y luego 2 buenas de las 7 que quedan de 8.
    const doble = [
      { n: 2, ac: 0, re: 2 },
      { n: 2, ac: 1, re: 2 },
    ];
    expect(aceptar(doble, 0.2, 'hipergeometrica', 10)).toBeCloseTo(28 / 45 + (16 / 45) * (21 / 28), 8);
  });
  it('de Poisson, contando fallos', () => {
    // Diez piezas a 0,1 fallos: media 1. e⁻¹ · (1 + 1) = 0,73576.
    expect(aceptar(una(10, 1), 0.1, 'poisson')).toBeCloseTo(0.7357589, 6);
  });
  it('en dos tandas', () => {
    // 0,59049 + 0,32805 · 0,59049.
    expect(aceptar(DOBLE, 0.1, 'binomial')).toBeCloseTo(0.7842002, 6);
  });
  it('lo peor que se acepta 95 y 10 veces de cada 100', () => {
    // Con n = 5 y Ac = 0: 1 − 0,95^(1/5) y 1 − 0,1^(1/5).
    expect(calidadCon(una(5, 0), 0.95, 'binomial')).toBeCloseTo(1 - 0.95 ** 0.2, 8);
    expect(calidadCon(una(5, 0), 0.1, 'binomial')).toBeCloseTo(1 - 0.1 ** 0.2, 8);
    // De 10, mirando 3 sin ninguna mal: con 1 mala, 0,7; con 0, 1.
    expect(calidadCon(una(3, 0), 0.95, 'hipergeometrica', 10)).toBe(0);
    expect(calidadCon(una(3, 0), 0.7, 'hipergeometrica', 10)).toBe(0.1);
  });
  it('elige la distribución y la curva solo baja', () => {
    expect(metodo(DOBLE, 'piezas', null)).toBe('binomial');
    expect(metodo(DOBLE, 'piezas', 100)).toBe('binomial');
    expect(metodo(DOBLE, 'piezas', 99)).toBe('hipergeometrica');
    expect(metodo(DOBLE, 'fallos', 99)).toBe('poisson');
    for (const c of [curva(DOBLE, 'binomial'), curva(DOBLE, 'hipergeometrica', 99), curva(una(200, 10), 'poisson')]) {
      expect(c[0]).toEqual({ p: 0, pa: 1 });
      expect(c.length).toBeGreaterThan(10);
      c.slice(1).forEach((x, i) => expect(x.pa).toBeLessThanOrEqual(c[i]!.pa + 1e-12));
    }
  });
});
it('lo dice con palabras', () => {
  const m = { modo: 'fija' as const, cuenta: 'piezas' as const, norma: null };
  const [a, ...mas] = DOBLE;
  expect(cuantasSeMiran({ ...m, filas: [{ hasta: null, ...a!, mas }] })).toBe(
    'Se miran 5: sin ninguna mal se acepta y con 2 o más, no. Si no, otras 5, y se admiten 1 en total',
  );
  expect(cuantasSeMiran({ ...m, filas: [{ hasta: null, n: 5, ac: 1, re: 2, mas: [] }] })).toBe(
    'Se miran 5 y se admiten 1 mal',
  );
  expect(segunNorma({ nombre: 'ISO 2859-1:1999', nivel: 'II', severidad: 'normal', aql: 1.5 })).toBe(
    'ISO 2859-1:1999, nivel II, normal, AQL 1,5',
  );
});
