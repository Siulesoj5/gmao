import { expect, it } from 'vitest';
import { ordenar, type Pendiente } from '../../../apps/server/src/features/calidad/domain/panel.ts';

it('primero lo grave y lo pasado de fecha; el mismo día todavía no corre prisa', () => {
  const p = (id: number, fecha: string | null, grave = false): Pendiente => ({
    ...{ tipo: 'accion', id, titulo: '', que: '', responsable_id: null, responsable: null, de: null },
    ...{ fecha, grave },
  });
  const r = ordenar(
    [p(1, null), p(2, '2026-05-10'), p(3, '2026-05-09'), p(4, null, true), p(5, '2026-06-01')],
    '2026-05-10',
  );
  expect(r.map((x) => [x.id, x.prisa])).toEqual([
    [3, true],
    [4, true],
    [2, false],
    [5, false],
    [1, false],
  ]);
});
