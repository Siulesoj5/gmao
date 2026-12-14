import { describe, expect, it } from 'vitest';
import { escalaLog, jackknife, marcasLog, rangoLog } from '#lib/features/indicadores/jackknife.ts';
import { marcasLineales, ultimosMeses } from '#lib/features/indicadores/serie.ts';

describe('diagrama Jack-knife (Knights, 2001)', () => {
  // Cuatro categorías: Σn = 4 + 1 + 1 + 6 = 12 averías; ΣD = 2 + 6 + 1 + 15 = 24 h de parada.
  // Límite de MTTR = ΣD / Σn = 24 / 12 = 2 h. Límite de averías = Σn / N = 12 / 4 = 3.
  const numero = [
    { clave: 'A', valor: 4 },
    { clave: 'B', valor: 1 },
    { clave: 'C', valor: 1 },
    { clave: 'E', valor: 6 },
  ];
  const parada = [
    { clave: 'A', valor: 2 },
    { clave: 'B', valor: 6 },
    { clave: 'C', valor: 1 },
    { clave: 'E', valor: 15 },
  ];

  it('límites y cuadrantes calculados a mano', () => {
    const jk = jackknife(numero, parada);
    expect(jk.limiteMttr).toBe(2);
    expect(jk.limiteN).toBe(3);
    const por = Object.fromEntries(jk.puntos.map((p) => [p.clave, p]));
    // A: MTTR = 2 / 4 = 0,5 h (< 2) y 4 averías (> 3) → crónica
    expect(por.A).toMatchObject({ mttr: 0.5, cuadrante: 'cronico' });
    // B: MTTR = 6 / 1 = 6 h (> 2) y 1 avería (< 3) → aguda
    expect(por.B).toMatchObject({ mttr: 6, cuadrante: 'agudo' });
    // C: MTTR = 1 h y 1 avería → bajo control
    expect(por.C).toMatchObject({ mttr: 1, cuadrante: 'controlado' });
    // E: MTTR = 15 / 6 = 2,5 h (> 2) y 6 averías (> 3) → aguda y crónica
    expect(por.E).toMatchObject({ mttr: 2.5, cuadrante: 'agudo-cronico' });
  });

  it('sin parada registrada el MTTR es 0; sin averías no hay puntos', () => {
    expect(jackknife([{ clave: 'X', valor: 2 }], []).puntos[0]!.mttr).toBe(0);
    expect(jackknife([], []).puntos).toEqual([]);
  });

  it('escala y marcas logarítmicas', () => {
    // log10(10) está a mitad de camino entre log10(1) y log10(100)
    expect(escalaLog(1, 100, 0, 200)(10)).toBe(100);
    expect(marcasLog(1, 100)).toEqual([1, 2, 5, 10, 20, 50, 100]);
    // 1,5 × 0,8 = 1,2 → 1; 6 × 1,25 = 7,5 → 10
    expect(rangoLog([1.5, 6])).toEqual([1, 10]);
    // 4 × 0,8 = 3,2 → 2; 4 × 1,25 = 5 → 5
    expect(rangoLog([4])).toEqual([2, 5]);
    // 2 × 0,8 = 1,6 → 1; 2 × 1,25 = 2,5 → 5: el 2 ya no queda en el borde
    expect(rangoLog([2])).toEqual([1, 5]);
  });
});

describe('series por meses', () => {
  it('últimos meses con su primer y último día; el actual, hasta hoy', () => {
    expect(ultimosMeses(3, new Date('2026-12-14T12:00:00Z'))).toEqual([
      { clave: '2026-10', etiqueta: 'oct', desde: '2026-10-01', hasta: '2026-10-31' },
      { clave: '2026-11', etiqueta: 'nov', desde: '2026-11-01', hasta: '2026-11-30' },
      { clave: '2026-12', etiqueta: 'dic', desde: '2026-12-01', hasta: '2026-12-14' },
    ]);
  });

  it('marcas redondas de un eje lineal', () => {
    // De 0 a 100 en unas 4 marcas: paso bruto 25 → paso 25
    expect(marcasLineales(0, 100)).toEqual([0, 25, 50, 75, 100]);
    // De 90 a 100: paso bruto 2,5 → paso 2,5
    expect(marcasLineales(90, 100)).toEqual([90, 92.5, 95, 97.5, 100]);
  });
});
