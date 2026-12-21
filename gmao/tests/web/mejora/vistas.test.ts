import { describe, expect, it } from 'vitest';
import {
  eficaciaDelAnio,
  espinasIshikawa,
  grupoAccion,
  haceCuanto,
  porGrupoAccion,
  progresoAnalisis,
  recortar,
} from '#lib/features/mejora/vistas.ts';

const HOY = '2026-12-21';
const accion = (
  estado: 'pendiente' | 'en_curso' | 'hecha' | 'descartada',
  extra: { n?: number } & Record<string, unknown> = {},
) => ({
  estado,
  eficacia: '' as '' | 'eficaz' | 'no_eficaz',
  fecha_limite: null as string | null,
  hecha: null as string | null,
  ...extra,
});

describe('acciones por grupo', () => {
  it('vencida solo si sigue abierta y la fecha límite ya pasó; el mismo día aún no', () => {
    expect(grupoAccion(accion('pendiente', { fecha_limite: '2026-12-20' }), HOY)).toBe('vencida');
    expect(grupoAccion(accion('en_curso', { fecha_limite: '2026-12-20' }), HOY)).toBe('vencida');
    expect(grupoAccion(accion('pendiente', { fecha_limite: HOY }), HOY)).toBe('abierta');
    expect(grupoAccion(accion('pendiente'), HOY)).toBe('abierta');
    expect(grupoAccion(accion('hecha', { fecha_limite: '2026-01-01' }), HOY)).toBe('por_valorar');
    expect(grupoAccion(accion('hecha', { eficacia: 'no_eficaz' }), HOY)).toBe('valorada');
    expect(grupoAccion(accion('descartada', { fecha_limite: '2026-01-01' }), HOY)).toBe('descartada');
  });

  it('cada grupo va por fecha límite y las que no tienen, al final', () => {
    const g = porGrupoAccion(
      [
        accion('pendiente', { fecha_limite: null, n: 1 }),
        accion('pendiente', { fecha_limite: '2027-01-15', n: 2 }),
        accion('pendiente', { fecha_limite: '2027-01-10', n: 3 }),
      ],
      HOY,
    );
    expect(g.find((x) => x.clave === 'abierta')!.elementos.map((a) => a.n)).toEqual([3, 2, 1]);
    expect(g.map((x) => x.clave)).toEqual(['vencida', 'abierta', 'por_valorar', 'valorada', 'descartada']);
  });

  it('la eficacia cuenta solo las hechas este año y ya valoradas', () => {
    const r = eficaciaDelAnio(
      [
        accion('hecha', { eficacia: 'eficaz', hecha: '2026-03-02 10:00:00' }),
        accion('hecha', { eficacia: 'no_eficaz', hecha: '2026-07-10 10:00:00' }),
        accion('hecha', { eficacia: '', hecha: '2026-12-15 10:00:00' }),
        accion('hecha', { eficacia: 'eficaz', hecha: '2025-11-01 10:00:00' }),
      ],
      2026,
    );
    expect(r).toEqual({ eficaces: 1, valoradas: 2 });
  });
});

describe('análisis', () => {
  it('el progreso son las cerradas (hechas o descartadas) de todas', () => {
    expect(progresoAnalisis({ acciones: 4, acciones_abiertas: 2 })).toEqual({ cerradas: 2, total: 4, fraccion: 0.5 });
    expect(progresoAnalisis({ acciones: 0, acciones_abiertas: 0 }).fraccion).toBe(0);
  });
});

describe('diagrama de causa y efecto', () => {
  const vacio = { mano_obra: [], metodo: [], maquina: [], material: [], medicion: [], medio_ambiente: [] };

  it('tres espinas arriba y tres abajo, a 230 de distancia e inclinadas 100 hacia la cabeza', () => {
    const e = espinasIshikawa(vacio);
    expect(e.map((x) => [x.m, x.arriba, x.x, x.y, x.xUnion])).toEqual([
      ['mano_obra', true, 180, 50, 280],
      ['metodo', true, 410, 50, 510],
      ['maquina', true, 640, 50, 740],
      ['material', false, 180, 450, 280],
      ['medicion', false, 410, 450, 510],
      ['medio_ambiente', false, 640, 450, 740],
    ]);
  });

  it('reparte las causas a partes iguales por la espina', () => {
    // Una causa en la primera espina de arriba: a medio camino de (180, 50) a (280, 250), es decir (230, 150).
    // Dos en la primera de abajo: a 1/3 y 2/3 de (180, 450) a (280, 250): (213,3; 383,3) y (246,7; 316,7).
    const e = espinasIshikawa({ ...vacio, mano_obra: ['Sin formación'], material: ['A', 'B'] });
    expect(e[0]!.causas).toEqual([{ texto: 'Sin formación', completo: 'Sin formación', x: 230, y: 150 }]);
    const [a, b] = e[3]!.causas;
    expect(a!.x).toBeCloseTo(213.33, 2);
    expect(a!.y).toBeCloseTo(383.33, 2);
    expect(b!.x).toBeCloseTo(246.67, 2);
    expect(b!.y).toBeCloseTo(316.67, 2);
  });

  it('caben cuatro por espina; las demás se cuentan', () => {
    const e = espinasIshikawa({ ...vacio, metodo: ['1', '2', '3', '4', '5', '6'] });
    expect(e[1]!.causas).toHaveLength(4);
    expect(e[1]!.mas).toBe(2);
  });

  it('recorta los textos largos por la última palabra que cabe entera (33 letras y los puntos)', () => {
    expect(recortar('Corto', 34)).toBe('Corto');
    expect(recortar('Arranque de la línea 2 con todo a la vez y sin esperar', 34)).toBe(
      'Arranque de la línea 2 con todo…',
    );
  });
});

describe('hace cuánto', () => {
  it('días hasta un mes y luego la fecha', () => {
    expect(haceCuanto('2026-12-21 08:00:00', HOY)).toBe('hoy');
    expect(haceCuanto('2026-12-20', HOY)).toBe('ayer');
    // Del 15 al 21 de diciembre van 6 días.
    expect(haceCuanto('2026-12-15', HOY)).toBe('hace 6 días');
    expect(haceCuanto('2026-11-21', HOY)).toBe('hace 30 días');
    expect(haceCuanto('2026-11-20', HOY)).toBe('20 nov');
  });
});
