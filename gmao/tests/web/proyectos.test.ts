import { expect, it } from 'vitest';
import { avance, ordenar } from '#lib/features/mejora/proyectos.ts';

it('dice cómo va en palabras', () => {
  expect([null, 100, 130, 40, 0, -5].map((l) => avance(l).texto)).toEqual([
    'Sin medir todavía',
    'Objetivo conseguido',
    'Objetivo conseguido',
    '40 % del camino',
    'Igual que al empezar',
    'Peor que al empezar',
  ]);
});
it('primero los que están en marcha, por prioridad', () => {
  const p = (titulo: string, estado: 'abierto' | 'cerrado', prioridad: number) => ({ titulo, estado, prioridad });
  const l = [p('d', 'cerrado', 125), p('c', 'abierto', 5), p('b', 'abierto', 60), p('a', 'abierto', 60)];
  expect(ordenar(l).map((x) => x.titulo)).toEqual(['a', 'b', 'c', 'd']);
});
