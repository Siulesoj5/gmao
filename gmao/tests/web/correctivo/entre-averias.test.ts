import { describe, expect, it } from 'vitest';
import {
  acumulado,
  ALTO,
  ANCHO,
  columnasTbf,
  deUnaMaquina,
  MARGEN,
  type AveriaUso,
} from '#lib/features/correctivo/entre-averias.ts';

const averia = (id: number, creada: string, horas: number | null, tbf: number | null, activo_id = 1): AveriaUso => ({
  id,
  activo_id,
  creada: `${creada} 08:00:00`,
  titulo: 'Avería',
  horas_uso_fallo: horas,
  tbf_horas: tbf,
});
// Como llegan del servidor: de la más reciente a la más antigua. TBF: 1400 − 1300 = 100 y 1300 − 1000 = 300; media 200.
const lista = [
  averia(3, '2026-05-01', 1400, 100),
  averia(2, '2025-06-01', 1300, 300),
  averia(1, '2025-01-01', 1000, null),
];
const base = ALTO - MARGEN.abajo;
const altoUtil = base - MARGEN.arriba;

describe('horas de uso entre averías', () => {
  it('una columna por avería con TBF, de la más antigua a la más reciente, y la media a su altura', () => {
    const g = columnasTbf(lista, 200)!;
    expect(g.columnas.map((c) => c.averia.id)).toEqual([2, 3]);
    expect(g.columnas.map((c) => c.rotulo)).toEqual(['2025', '2026']);
    expect(g.marcas.map((m) => m.valor)).toEqual([0, 100, 200, 300]);
    expect(g.media).toBeCloseTo(base - (altoUtil * 2) / 3);
  });

  it('el eje cubre siempre el valor mayor', () => {
    const g = columnasTbf([averia(1, '2025-01-01', 940, 940)], 940)!;
    expect(g.marcas.at(-1)!.valor).toBeGreaterThanOrEqual(940);
    expect(g.marcas.at(-1)!.y).toBeCloseTo(MARGEN.arriba);
  });

  it('los años que se pisarían no se escriben', () => {
    const muchas = Array.from({ length: 60 }, (_, i) => averia(i, `${1960 + i}-01-01`, i, 1));
    const x = columnasTbf(muchas, 1)!
      .columnas.filter((c) => c.rotulo)
      .map((c) => c.cx);
    expect(x.length).toBeGreaterThan(1);
    expect(Math.min(...x.slice(1).map((v, i) => v - x[i]!))).toBeGreaterThanOrEqual(36);
  });

  it('sin ningún TBF no hay gráfico', () => {
    expect(columnasTbf([averia(1, '2025-01-01', 1000, null)], null)).toBeNull();
  });
});

describe('averías acumuladas', () => {
  it('cuenta desde la primera de la lista y la recta une la primera con la última', () => {
    const g = acumulado(lista)!;
    const x0 = MARGEN.izquierda + 8;
    const x1 = ANCHO - MARGEN.derecha;
    expect(g.puntos.map((p) => p.n)).toEqual([1, 2, 3]);
    // La segunda, a 300 de las 400 h que hay entre la primera y la última.
    expect(g.puntos.map((p) => p.x)).toEqual([x0, x0 + (x1 - x0) * 0.75, x1]);
    expect(g.puntos[1]!.y).toBeCloseTo(base - (altoUtil * 2) / 3);
    expect(g.recta).toEqual({ x1: x0, y1: g.puntos[0]!.y, x2: x1, y2: MARGEN.arriba });
  });

  it('hacen falta dos averías con horas distintas', () => {
    expect(acumulado([lista[0]!, averia(9, '2026-06-01', null, null)])).toBeNull();
    expect(acumulado([averia(1, '2026-01-01', 50, null), averia(2, '2026-01-02', 50, 0)])).toBeNull();
  });
});

it('solo se dibuja con una máquina', () => {
  expect(deUnaMaquina(lista)).toBe(true);
  expect(deUnaMaquina([...lista, averia(4, '2026-01-01', 10, null, 2)])).toBe(false);
  expect(deUnaMaquina([])).toBe(false);
});
