import { describe, expect, it } from 'vitest';
import {
  c4,
  calcularBase,
  capacidad,
  cartas,
  type Dato,
  normal,
  normalidad,
  REGLAS_SENAL,
} from '../../../apps/server/src/features/calidad/domain/proceso.ts';

const sueltos = (xs: number[], fuera: number[] = []): Dato[] =>
  xs.map((valor, i) => ({ subgrupo: i + 1, valor, tamano: null, excluido: fuera.includes(i + 1) }));
const grupos = (xs: number[][]): Dato[] =>
  xs.flatMap((g, i) => g.map((valor) => ({ subgrupo: i + 1, valor, tamano: null, excluido: false })));
const conteos = (xs: [number, number][]): Dato[] =>
  xs.map(([valor, tamano], i) => ({ subgrupo: i + 1, valor, tamano, excluido: false }));

describe('control estadístico de un proceso', () => {
  it('c4 coincide con las tablas', () => {
    expect(c4(2)).toBeCloseTo(0.7979, 4);
    expect(c4(5)).toBeCloseTo(0.94, 4);
    expect(c4(10)).toBeCloseTo(0.9727, 4);
    expect(c4(25)).toBeCloseTo(0.9896, 4);
  });

  it('valores sueltos: los límites salen de los saltos', () => {
    // Media 11,6. Saltos 2, 1, 2, 1: media 1,5. Límites 11,6 ± 2,66·1,5 y, para los saltos, 3,267·1,5.
    const d = sueltos([10, 12, 11, 13, 12]);
    const { principal, variacion } = cartas(d, 'x_mr', 1, calcularBase(d, 'x_mr', 1)!, []);
    expect(principal.centro).toBeCloseTo(11.6, 10);
    expect(principal.puntos[0]!.lsc).toBeCloseTo(11.6 + 2.66 * 1.5, 2);
    expect(principal.puntos[0]!.lic).toBeCloseTo(11.6 - 2.66 * 1.5, 2);
    expect(variacion!.centro).toBeCloseTo(1.5, 10);
    expect(variacion!.puntos.map((p) => p.valor)).toEqual([2, 1, 2, 1]);
    expect(variacion!.puntos[0]!.lsc).toBeCloseTo(3.267 * 1.5, 2);
    expect(variacion!.puntos[0]!.lic).toBe(0);
  });

  it('un valor apartado se ve, pero ni pone límites ni corta los saltos', () => {
    const d = sueltos([10, 12, 99, 11, 13, 12], [3]);
    const b = calcularBase(d, 'x_mr', 1)!;
    expect(b.centro).toBeCloseTo(11.6, 10);
    const r = cartas(d, 'x_mr', 1, b, REGLAS_SENAL);
    expect(r.principal.puntos[2]).toMatchObject({ valor: 99, excluido: true, senales: [] });
    expect(r.variacion!.puntos.map((p) => p.valor)).toEqual([2, 1, 2, 1]);
  });

  it('media y recorrido, con A2, D3 y D4 de las tablas', () => {
    // Grupos de 5: medias 3, 4 y 5; recorridos 4, 4 y 4. A2 = 0,577; D4 = 2,114; D3 = 0.
    const d = grupos([
      [1, 2, 3, 4, 5],
      [2, 3, 4, 5, 6],
      [3, 4, 5, 6, 7],
    ]);
    const r = cartas(d, 'x_r', 5, calcularBase(d, 'x_r', 5)!, []);
    expect(r.principal.puntos.map((p) => p.valor)).toEqual([3, 4, 5]);
    expect(r.principal.puntos[0]!.lsc).toBeCloseTo(4 + 0.577 * 4, 2);
    expect(r.variacion!.puntos[0]!.lsc).toBeCloseTo(2.114 * 4, 2);
    expect(r.variacion!.puntos[0]!.lic).toBe(0);
  });

  it('media y desviación, con A3, B3 y B4 de las tablas', () => {
    // Cada grupo tiene desviación √2,5 = 1,5811. A3 = 1,427; B4 = 2,089; B3 = 0.
    const d = grupos([
      [1, 2, 3, 4, 5],
      [3, 4, 5, 6, 7],
    ]);
    const r = cartas(d, 'x_s', 5, calcularBase(d, 'x_s', 5)!, []);
    expect(r.principal.puntos[0]!.lsc).toBeCloseTo(4 + 1.427 * 1.5811, 2);
    expect(r.variacion!.puntos[0]!.lsc).toBeCloseTo(2.089 * 1.5811, 2);
  });

  it('los que cuentan: p, np, c y u', () => {
    // 5 malas de 100: p = 0,05. En la de 50, 0,05 + 3·√(0,05·0,95/50) = 0,1425.
    const p = conteos([
      [2, 50],
      [3, 50],
    ]);
    const rp = cartas(p, 'p', 1, calcularBase(p, 'p', 1)!, []).principal;
    expect(rp.puntos.map((x) => x.valor)).toEqual([0.04, 0.06]);
    expect(rp.puntos[0]!.lsc).toBeCloseTo(0.1425, 4);
    expect(rp.puntos[0]!.lic).toBe(0);
    // El límite va con lo que se mira en cada punto: con 200, 0,05 + 3·√(0,05·0,95/200) = 0,0962.
    const otro = conteos([
      [2.5, 50],
      [10, 200],
    ]);
    expect(cartas(otro, 'p', 1, calcularBase(otro, 'p', 1)!, []).principal.puntos[1]!.lsc).toBeCloseTo(0.0962, 4);
    // np con muestra de 50: centro 2,5 y límite 2,5 + 3·√(2,5·0,95) = 7,123.
    const np = sueltos([2, 3]);
    const rnp = cartas(np, 'np', 50, calcularBase(np, 'np', 50)!, []).principal;
    expect(rnp.centro).toBeCloseTo(2.5, 10);
    expect(rnp.puntos[0]!.lsc).toBeCloseTo(7.123, 3);
    // c: centro 4 y límite 4 + 3·√4 = 10. u: 8 defectos en 4 unidades, 2 + 3·√(2/2) = 5.
    const c = sueltos([3, 5]);
    expect(cartas(c, 'c', 1, calcularBase(c, 'c', 1)!, []).principal.puntos[0]!.lsc).toBeCloseTo(10, 10);
    const u = conteos([
      [3, 2],
      [5, 2],
    ]);
    expect(cartas(u, 'u', 1, calcularBase(u, 'u', 1)!, []).principal.puntos[0]!.lsc).toBeCloseTo(5, 10);
  });

  describe('señales', () => {
    const base = { centro: 0, sigma: 1 };
    const de = (xs: number[], fuera: number[] = []) =>
      cartas(sueltos(xs, fuera), 'x_mr', 1, base, REGLAS_SENAL).principal.puntos.map((p) => p.senales);
    it('justo en el límite no está fuera', () => {
      expect(de([3, -3.01])).toEqual([[], ['fuera']]);
    });
    it('nueve seguidos al mismo lado, y no ocho', () => {
      const xs = [0.1, 0.3, 0.2, 0.4, 0.1, 0.3, 0.2, 0.3, 0.1];
      expect(de(xs).at(-1)).toEqual(['nueve']);
      expect(de(xs.slice(1)).flat()).toEqual([]);
      expect(de([...xs.slice(0, 4), -0.1, ...xs.slice(4)]).flat()).toEqual([]);
      // Uno apartado en medio no cuenta ni corta la racha.
      expect(de([...xs.slice(0, 4), -0.1, ...xs.slice(4)], [5]).at(-1)).toEqual(['nueve']);
    });
    it('seis seguidos subiendo o bajando', () => {
      expect(de([-0.5, -0.3, -0.1, 0.1, 0.3, 0.5]).at(-1)).toEqual(['seis']);
      expect(de([-0.5, -0.3, -0.1, -0.1, 0.3, 0.5]).flat()).toEqual([]);
    });
    it('dos de tres pasados dos sigmas y cuatro de cinco pasada una, por el mismo lado', () => {
      expect(de([2.1, 0, 2.2]).at(-1)).toEqual(['dos_de_tres']);
      expect(de([2.1, 0, -2.2]).flat()).toEqual([]);
      expect(de([1.1, 1.2, -0.5, 1.3, 1.1]).at(-1)).toEqual(['cuatro_de_cinco']);
      expect(de([1.1, 1.2, -0.5, 1.3, 0.9]).flat()).toEqual([]);
    });
    it('solo mira las que se eligen', () => {
      expect(cartas(sueltos([5]), 'x_mr', 1, base, ['nueve']).principal.puntos[0]!.senales).toEqual([]);
    });
  });

  it('la normal y Anderson-Darling, contra valores calculados aparte con SciPy y statsmodels', () => {
    expect(normal(1.96)).toBeCloseTo(0.9750021, 7);
    expect(normal(-3)).toBeCloseTo(0.0013499, 7);
    const bien = normalidad([9.8, 10.1, 10, 10.3, 9.9, 10.2, 9.7, 10, 10.1, 9.9, 10.4, 10])!;
    expect(bien.a2).toBeCloseTo(0.189978, 6);
    expect(bien.p).toBeCloseTo(0.873434, 5);
    const medio = normalidad(Array.from({ length: 20 }, (_, i) => (i + 1) ** 2))!;
    expect(medio.a2).toBeCloseTo(0.625151, 6);
    expect(medio.p).toBeCloseTo(0.088807, 5);
    const mal = normalidad([1, 1.1, 1.2, 1.1, 1.3, 1.2, 5, 9, 1.4, 1.1, 1.2, 20])!;
    expect(mal.a2).toBeCloseTo(2.383098, 5);
    expect(mal.p).toBeLessThan(1e-5);
    expect(normalidad([1, 1, 1, 1, 1, 1, 1, 1])).toBeNull();
    expect(normalidad([1, 2, 3])).toBeNull();
  });

  describe('capacidad', () => {
    it('separa la variación de dentro de los grupos y la de todos juntos', () => {
      // Grupos de 2 con recorrido 1: sigma 1/1,1284 = 0,8862. Media 5. De 0 a 10: Cp = 10/(6·0,8862) = 1,8807.
      const d = grupos([
        [3, 4],
        [6, 7],
        [4, 5],
        [5, 6],
      ]);
      const r = capacidad(d, 'x_r', 2, { min: 0, max: 10 }, false)!;
      expect(r.media).toBe(5);
      expect(r.cp).toBeCloseTo(1.8807, 4);
      expect(r.cpk).toBeCloseTo(1.8807, 4);
      // Suma de cuadrados 4+1+1+4+1+0+0+1 = 12; entre 7 y raíz: 1,3093. Pp = 10/(6·1,3093) = 1,273.
      expect(r.sigma_total).toBeCloseTo(1.3093, 4);
      expect(r.pp).toBeCloseTo(1.273, 3);
      expect(r.avisos).toContain('pocos');
    });
    it('con un solo límite no hay Cp, y sin ninguno, nada', () => {
      const d = sueltos([10, 12, 11, 13, 12]);
      const r = capacidad(d, 'x_mr', 1, { min: null, max: 15 }, false)!;
      expect(r.cp).toBeNull();
      // (15 − 11,6)/(3·1,3293) = 0,8526.
      expect(r.cpk).toBeCloseTo(0.8526, 4);
      expect(capacidad(d, 'x_mr', 1, { min: null, max: null }, false)!.cpk).toBeNull();
      expect(capacidad(conteos([[1, 5]]), 'p', 1, { min: 0, max: 1 }, false)).toBeNull();
    });
    it('avisa si se mueve y si cada valor depende del anterior', () => {
      const r = capacidad(sueltos(Array.from({ length: 120 }, (_, i) => i)), 'x_mr', 1, { min: 0, max: 200 }, false)!;
      expect(r.avisos).toEqual(expect.arrayContaining(['inestable', 'dependiente']));
      expect(r.avisos).not.toContain('pocos');
    });
    it('si no varía nada, no se inventa un índice', () => {
      expect(capacidad(sueltos([5, 5, 5]), 'x_mr', 1, { min: 0, max: 10 }, false)).toMatchObject({
        cp: null,
        ppk: null,
      });
    });
  });
});
