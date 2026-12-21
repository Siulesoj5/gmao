import { describe, expect, it } from 'vitest';
import { diaCorto, ordenar, porEstado, vencida } from '#lib/features/ordenes/lista.ts';

const o = (id: number, estado: string, prioridad: number, creada: string, fecha_programada: string | null = null) =>
  ({ id, estado, prioridad, creada, fecha_programada }) as Parameters<typeof vencida>[0];

describe('lista de órdenes', () => {
  const lista = [
    o(1, 'asignada', 3, '2026-12-10 08:00:00', '2026-12-29'),
    o(2, 'asignada', 1, '2026-12-17 08:00:00', '2026-12-20'),
    o(3, 'aviso', 2, '2026-12-18 08:00:00'),
    o(4, 'asignada', 3, '2026-12-12 08:00:00', '2026-12-23'),
    o(5, 'cerrada', 3, '2026-12-01 08:00:00', '2026-12-05'),
  ];

  it('agrupa por estado en el orden en que avanza una orden y deja fuera los estados vacíos', () => {
    expect(porEstado(lista, 'urgencia').map((g) => [g.nombre, g.ordenes.map((x) => x.id)])).toEqual([
      ['Aviso', [3]],
      ['Asignada', [2, 4, 1]],
      ['Cerrada', [5]],
    ]);
  });

  it('por fecha prevista, las que no tienen van al final', () => {
    expect(ordenar(lista, 'prevista').map((x) => x.id)).toEqual([5, 2, 4, 1, 3]);
    expect(ordenar(lista, 'recientes').map((x) => x.id)).toEqual([3, 2, 4, 1, 5]);
  });

  it('una orden está vencida si su fecha prevista ya pasó y sigue sin acabar', () => {
    expect(lista.map((x) => vencida(x, '2026-12-21'))).toEqual([false, true, false, false, false]);
  });

  it('escribe la fecha corta, con el año solo si no es el de hoy', () => {
    const hoy = new Date(2026, 11, 21);
    expect(diaCorto('2026-12-18', hoy)).toBe('18 dic');
    expect(diaCorto('2025-03-02 10:00:00', hoy)).toBe('2 mar 2025');
    expect(diaCorto(null, hoy)).toBe('—');
  });
});
