import { describe, expect, it } from 'vitest';
import { type Comprobacion, derivas, sugerir } from '../../../apps/server/src/features/instrumentos/domain/deriva.ts';

const p = (error: number, incertidumbre: number | null = null) => ({
  ...{ referencia: 100, indicacion: 100 + error, incertidumbre },
});
let n = 0;
const acto = (fecha: string, antes: number | null, b: Partial<Comprobacion> = {}): Comprobacion => ({
  ...{ id: ++n, tipo: 'calibracion', fecha, error_maximo: 1, regla: 'simple' },
  ...{ antes: antes === null ? [] : [p(antes)], despues: [], ...b },
});

describe('cómo se va desviando un aparato', () => {
  it('la recta de tres fechas y cuándo se pasa', () => {
    // 0,1 más cada 100 días: 0,36525 al año. Del 0,3 al 1 faltan 700 días desde el 2026-07-20.
    const [d] = derivas([acto('2026-01-01', 0.1), acto('2026-04-11', 0.2), acto('2026-07-20', 0.3)], 1);
    expect(d!.por_ano).toBeCloseTo(0.36525, 6);
    expect(d!.llega).toBe('2028-06-19');
  });
  it('un ajuste empieza la cuenta otra vez', () => {
    const [d] = derivas(
      [...[acto('2025-01-01', 0.8), acto('2026-01-01', 0.9, { despues: [p(0)] })], acto('2026-06-01', 0.1)],
      1,
    );
    expect(d!.medidas).toEqual([
      { fecha: '2026-01-01', error: 0 },
      { fecha: '2026-06-01', error: 0.1 },
    ]);
    expect(d!.por_ano).toBeNull();
    expect(derivas([acto('2026-01-01', 0.8), acto('2026-02-01', null, { tipo: 'ajuste' })], 1)).toEqual([]);
  });
  it('si no se mueve, no llega nunca', () => {
    const [d] = derivas([acto('2026-01-01', 0.1), acto('2026-04-11', 0.1), acto('2026-07-20', 0.1)], 1);
    expect(d).toMatchObject({ por_ano: 0, llega: null });
  });
});

describe('cada cuánto conviene calibrarlo', () => {
  const ver = (xs: Comprobacion[]) => sugerir(xs, 12, derivas(xs, 1));
  it('dos veces seguidas muy bien: se alarga; una sola: no', () => {
    const dos = [acto('2024-01-01', 0), acto('2025-01-01', 0.1), acto('2026-01-01', 0.1)];
    expect(ver(dos)).toEqual({ meses: 18, motivo: 'llega_bien' });
    expect(ver(dos.slice(1))).toBeNull();
    expect(ver([dos[0]!, acto('2025-01-01', 0.1), acto('2026-01-01', 0.9)])).not.toMatchObject({
      motivo: 'llega_bien',
    });
  });
  it('si llegó midiendo mal, se acorta', () => {
    expect(ver([acto('2025-01-01', 0), acto('2026-01-01', 1.1, { despues: [p(0)] })])).toEqual({
      ...{ meses: 6, motivo: 'llego_mal' },
    });
    expect(ver([acto('2026-01-01', 1.1)])).toBeNull();
  });
  it('si se va a pasar antes de la próxima, se acorta hasta ahí', () => {
    // Medio punto cada 365 días: del 0,8 al 1 faltan 146 días, menos de cinco meses.
    const xs = [acto('2024-01-02', -0.2), acto('2025-01-01', 0.3), acto('2026-01-01', 0.8)];
    expect(ver(xs)).toEqual({ meses: 4, motivo: 'deriva' });
  });
  it('contando la incertidumbre, sin ella no se dice nada', () => {
    const g = (fecha: string, u: number | null) => acto(fecha, 0, { regla: 'guarda', antes: [p(0.5, u)] });
    expect(ver([g('2024-01-01', 0.1), g('2025-01-01', 0.1), g('2026-01-01', 0.1)])?.motivo).toBe('llega_bien');
    expect(ver([g('2024-01-01', 0.1), g('2025-01-01', 0.4), g('2026-01-01', 0.4)])).toBeNull();
    expect(ver([g('2024-01-01', 0.1), g('2025-01-01', 0.1), g('2026-01-01', null)])).toBeNull();
  });
});
