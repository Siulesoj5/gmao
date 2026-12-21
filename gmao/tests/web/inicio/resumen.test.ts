import { describe, expect, it } from 'vitest';
import {
  comparar,
  cuandoToca,
  cuentasResponsable,
  cuentasTecnico,
  diaCorto,
  diasHasta,
  frasePendientes,
  haceCuanto,
  loSiguiente,
  periodos,
  piesResponsable,
  porHacer,
  preventivoParaMi,
  preventivoSemana,
  quienes,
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

type T = O & { asignado: string | null; asignado_id: number | null; activo_codigo: string };
const t = (id: number, estado: O['estado'], prioridad: number, creada: string, asignado: string | null = null): T => ({
  ...o(id, estado, prioridad, creada),
  asignado,
  asignado_id: asignado ? 1 : null,
  activo_codigo: `M-${id}`,
});

describe('lista «Por hacer» del inicio', () => {
  const abiertas = [
    t(1, 'terminada', 3, '2026-12-01 10:00:00', 'Iván R.'),
    t(2, 'pendiente', 3, '2026-12-02 10:00:00'),
    t(3, 'aviso', 3, '2026-12-03 10:00:00'),
    t(4, 'pendiente', 1, '2026-12-04 10:00:00'),
    t(5, 'aviso', 1, '2026-12-05 10:00:00'),
    t(6, 'asignada', 2, '2026-12-06 10:00:00', 'Marta I.'),
  ];
  const mias = [abiertas[5]!, t(7, 'en_curso', 4, '2026-12-07 10:00:00', 'Marta I.')];
  const ids = (l: { tipo: string; orden: { id: number } }[]) => l.map((x) => `${x.tipo}:${x.orden.id}`);

  it('quien planifica ve avisos, sin asignar y partes, cada grupo de más urgente a menos, y después lo suyo', () => {
    expect(ids(porHacer(mias, abiertas, { planifica: true, ejecuta: true }))).toEqual([
      'aviso:5',
      'aviso:3',
      'sin_asignar:4',
      'sin_asignar:2',
      'validar:1',
      'mia:7',
      'mia:6',
    ]);
  });

  it('una orden que es a la vez del taller y mía sale una sola vez', () => {
    const mia = t(2, 'pendiente', 3, '2026-12-02 10:00:00');
    expect(ids(porHacer([mia], abiertas, { planifica: true, ejecuta: true })).filter((x) => x.endsWith(':2'))).toEqual([
      'sin_asignar:2',
    ]);
  });

  it('quien solo ejecuta ve sus órdenes, empezando por la que tiene en curso', () => {
    expect(ids(porHacer(mias, abiertas, { planifica: false, ejecuta: true }))).toEqual(['mia:7', 'mia:6']);
  });

  it('quien solo avisa ve sus avisos abiertos', () => {
    const suyos = [t(8, 'aviso', 3, '2026-12-08 10:00:00'), t(9, 'terminada', 3, '2026-12-09 10:00:00')];
    expect(ids(porHacer(suyos, [], { planifica: false, ejecuta: false }))).toEqual(['mi_aviso:8']);
  });
});

describe('líneas debajo de las cifras del responsable', () => {
  const ahora = new Date(2026, 11, 21, 12);
  it('dice el aviso más urgente, la espera más larga, de quién son los partes y cuántos vencidos son obligatorios', () => {
    const abiertas = [
      t(1, 'aviso', 3, '2026-12-20 09:00:00'),
      t(2, 'aviso', 1, '2026-12-21 08:00:00'),
      t(3, 'pendiente', 3, '2026-12-19 10:00:00'),
      t(4, 'pendiente', 3, '2026-12-15 10:00:00'),
      t(5, 'terminada', 3, '2026-12-10 10:00:00', 'Iván R.'),
      t(6, 'terminada', 3, '2026-12-11 10:00:00', 'Lucía M.'),
      t(7, 'terminada', 3, '2026-12-12 10:00:00', 'Iván R.'),
    ];
    const planes = [
      { vencido: true, tipo_inspeccion: 'puente_grua' },
      { vencido: true, tipo_inspeccion: null },
      { vencido: false, tipo_inspeccion: 'compresor' },
    ];
    expect(piesResponsable(abiertas, planes, ahora)).toEqual({
      avisos: 'M-2 · urgente',
      sin_asignar: 'la más antigua, hace 6 días',
      por_validar: 'de Iván R. y Lucía M.',
      vencidos: '1 es inspección obligatoria',
    });
  });

  it('sin nada pendiente, frases en positivo', () => {
    expect(piesResponsable([], [], ahora)).toEqual({
      avisos: 'ninguno nuevo',
      sin_asignar: 'todo repartido',
      por_validar: 'nada por validar',
      vencidos: 'al día',
    });
  });

  it('con más de dos personas resume el resto', () => {
    expect(quienes(['A', 'B', null, 'A', 'C', 'D'])).toBe('A, B y 2 más');
  });
});

describe('preventivo de la semana', () => {
  const ahora = new Date(2026, 11, 21, 12); // lunes 21 de diciembre de 2026
  it('nombra el día en corto', () => {
    expect(diaCorto('2026-12-19', ahora)).toBe('vencido');
    expect(diaCorto('2026-12-21', ahora)).toBe('hoy');
    expect(diaCorto('2026-12-22', ahora)).toBe('mañana');
    expect(diaCorto('2026-12-24', ahora)).toBe('jue 24');
    expect(diaCorto('2026-12-27', ahora)).toBe('dom 27');
  });

  it('lo vencido y lo de 7 días, sin lo que ya tiene orden abierta, de lo más atrasado a lo más lejano', () => {
    const p = (id: number, proxima_fecha: string | null, orden_abierta: number | null = null) => ({
      id,
      proxima_fecha,
      orden_abierta,
      especialidad: '',
    });
    const planes = [p(1, '2026-12-28'), p(2, '2026-12-29'), p(3, '2026-12-10'), p(4, '2026-12-22', 9), p(5, null)];
    expect(preventivoSemana(planes, ahora).map((x) => x.id)).toEqual([3, 1]);
  });
});
