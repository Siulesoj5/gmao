import { describe, expect, it } from 'vitest';
import {
  comparar,
  cuandoToca,
  cuentasResponsable,
  cuentasTecnico,
  diasHasta,
  frasePendientes,
  haceCuanto,
  loSiguiente,
  periodos,
  preventivoParaMi,
} from '#lib/features/inicio/resumen.ts';

type O = {
  id: number;
  estado: 'aviso' | 'pendiente' | 'asignada' | 'en_curso' | 'en_espera' | 'terminada';
  prioridad: number;
  creada: string;
};
const o = (id: number, estado: O['estado'], prioridad: number, creada = '2026-12-01 10:00:00'): O => ({
  id,
  estado,
  prioridad,
  creada,
});

describe('cuentas del inicio', () => {
  const lista = [
    o(1, 'en_curso', 1),
    o(2, 'asignada', 3),
    o(3, 'pendiente', 1),
    o(4, 'en_espera', 2),
    o(5, 'terminada', 1),
    o(6, 'aviso', 1),
  ];

  it('técnico: las terminadas y los avisos no cuentan como trabajo suyo', () => {
    expect(cuentasTecnico(lista)).toEqual({ urgentes: 2, en_curso: 1, por_empezar: 2, en_espera: 1 });
  });

  it('responsable: avisos, sin asignar, por validar y planes vencidos', () => {
    expect(cuentasResponsable(lista, [{ vencido: true }, { vencido: false }, { vencido: true }])).toEqual({
      avisos: 1,
      sin_asignar: 1,
      por_validar: 1,
      vencidos: 2,
    });
  });

  it('lo siguiente: lo empezado primero, luego por prioridad y la más antigua; sin las terminadas', () => {
    const l = [
      o(1, 'asignada', 3, '2026-12-01 10:00:00'),
      o(2, 'en_curso', 3, '2026-12-05 10:00:00'),
      o(3, 'asignada', 1, '2026-12-02 10:00:00'),
      o(5, 'asignada', 1, '2026-12-01 10:00:00'),
      o(4, 'terminada', 1, '2026-11-01 10:00:00'),
    ];
    expect(loSiguiente(l).map((x) => x.id)).toEqual([2, 5, 3, 1]);
  });
});

describe('textos del inicio', () => {
  it('frase de pendientes', () => {
    expect(frasePendientes(0, 0)).toBe('No tienes nada pendiente.');
    expect(frasePendientes(1, 0)).toBe('Tienes 1 cosa pendiente.');
    expect(frasePendientes(4, 1)).toBe('Tienes 4 cosas pendientes, 1 urgente.');
    expect(frasePendientes(5, 2)).toBe('Tienes 5 cosas pendientes, 2 urgentes.');
  });

  it('hace cuánto, con la fecha del servidor en UTC', () => {
    const ahora = new Date('2026-12-14T12:00:00Z');
    expect(haceCuanto('2026-12-14 08:00:00', ahora)).toBe('hoy');
    expect(haceCuanto('2026-12-13 08:00:00', ahora)).toBe('ayer');
    expect(haceCuanto('2026-12-10 12:00:00', ahora)).toBe('hace 4 días');
    // 21 días → 3 semanas; 92 días → 3 meses (de 30 días)
    expect(haceCuanto('2026-11-23 12:00:00', ahora)).toBe('hace 3 semanas');
    expect(haceCuanto('2026-09-13 12:00:00', ahora)).toBe('hace 3 meses');
  });

  it('cuándo toca un plan', () => {
    const hoy = new Date(2026, 11, 14, 9, 0);
    expect(diasHasta('2026-12-20', hoy)).toBe(6);
    expect(cuandoToca('2026-12-14', hoy)).toBe('toca hoy');
    expect(cuandoToca('2026-12-15', hoy)).toBe('toca mañana');
    expect(cuandoToca('2026-12-13', hoy)).toBe('venció ayer');
    expect(cuandoToca('2026-12-04', hoy)).toBe('venció hace 10 días');
    expect(cuandoToca('2026-12-24', hoy)).toBe('dentro de 10 días');
  });

  it('periodos de 30 días: el actual acaba hoy y el anterior, el día antes de empezar el actual', () => {
    expect(periodos(30, new Date('2026-12-14T12:00:00Z'))).toEqual({
      actual: { desde: '2026-11-14', hasta: '2026-12-14' },
      anterior: { desde: '2026-10-15', hasta: '2026-11-13' },
    });
  });

  it('comparar: flecha, cuánto y si es mejor o peor según hacia dónde es bueno', () => {
    expect(comparar(95.2, 93.7, true, 'puntos')).toEqual({
      texto: '▲ 1,5 puntos más que los 30 días anteriores',
      tono: 'mejor',
    });
    expect(comparar(6, 4, false)).toEqual({ texto: '▲ 2 más que los 30 días anteriores', tono: 'peor' });
    expect(comparar(3.1, 4.6, false, 'h')).toEqual({
      texto: '▼ 1,5 h menos que los 30 días anteriores',
      tono: 'mejor',
    });
    expect(comparar(2, 2, true)?.tono).toBe('igual');
    expect(comparar(null, 2, true)).toBeNull();
  });
});

describe('preventivo del técnico en el inicio', () => {
  const hoy = new Date(2026, 11, 19, 9, 0);
  const p = (id: number, proxima_fecha: string | null, especialidad = 'MEC', orden_abierta: number | null = null) => ({
    id,
    proxima_fecha,
    especialidad,
    orden_abierta,
  });
  it('lo vencido y lo de 7 días, de su especialidad y sin orden abierta, por fecha', () => {
    const planes = [
      p(1, '2026-12-30'), // dentro de 11 días: no
      p(2, '2026-12-26'), // dentro de 7 días: sí
      p(3, '2026-12-10'), // vencido: sí
      p(4, '2026-12-20', 'ELE'), // de otra especialidad: no
      p(5, '2026-12-20', 'MEC', 77), // ya tiene orden: no
      p(6, null), // por horas, sin fecha: no
      p(7, '2026-12-21', ''), // sin especialidad: para cualquiera
    ];
    expect(preventivoParaMi(planes, 'MEC', hoy).map((x) => x.id)).toEqual([3, 7, 2]);
    // Sin especialidad propia ve también los de otras.
    expect(preventivoParaMi(planes, '', hoy).map((x) => x.id)).toEqual([3, 4, 7, 2]);
  });
});
