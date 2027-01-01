import { describe, expect, it } from 'vitest';
import { diasAtraso, pedidosQueFaltan, tramosAbiertas, urgentesYAtrasadas } from '#lib/features/inicio/taller.ts';

const o = (id: number, estado: string, extra: Partial<Parameters<typeof urgentesYAtrasadas>[0][number]> = {}) => ({
  id,
  estado,
  prioridad: 3,
  maquina_parada: false,
  fecha_programada: null,
  tipo: 'correctiva',
  creada: `2026-12-${String(id).padStart(2, '0')} 08:00:00`,
  ...extra,
});

describe('panel del taller', () => {
  it('reparte la barra entre las abiertas: 2 avisos de 4 abiertas son el 50 %; las cerradas no cuentan', () => {
    const t = tramosAbiertas([o(1, 'aviso'), o(2, 'aviso'), o(3, 'asignada'), o(4, 'en_curso'), o(5, 'cerrada')]);
    expect(t.map((x) => [x.estado, x.n, x.ancho])).toEqual([
      ['aviso', 2, 50],
      ['pendiente', 0, 0],
      ['asignada', 1, 25],
      ['en_curso', 1, 25],
      ['en_espera', 0, 0],
    ]);
  });

  it('días de atraso: programada el 12 y hoy 21 son 9; hoy mismo o sin fecha, 0', () => {
    expect(diasAtraso('2026-12-12', '2026-12-21')).toBe(9);
    expect(diasAtraso('2026-12-21', '2026-12-21')).toBe(0);
    expect(diasAtraso(null, '2026-12-21')).toBe(0);
  });

  it('primero la máquina parada, luego las urgentes y luego la más atrasada', () => {
    const l = urgentesYAtrasadas(
      [
        o(1, 'asignada', { fecha_programada: '2026-12-18' }),
        o(2, 'pendiente', { prioridad: 1 }),
        o(3, 'en_espera', { maquina_parada: true }),
        o(4, 'asignada', { fecha_programada: '2026-12-12' }),
        o(5, 'asignada'),
        o(6, 'cerrada', { prioridad: 1 }),
      ],
      '2026-12-21',
    );
    expect(l.map((x) => x.id)).toEqual([3, 2, 4, 1]);
  });
});

it('los pedidos que faltan, primero el que antes se espera', () => {
  const p = (id: number, estado: string, fecha_prevista: string | null) => ({ id, estado, fecha_prevista });
  const l = [
    p(1, 'pedido', null),
    p(2, 'parcial', '2027-02-01'),
    p(3, 'recibido', '2027-01-01'),
    p(4, 'pedido', '2027-01-15'),
    p(5, 'borrador', null),
  ];
  expect(pedidosQueFaltan(l).map((x) => x.id)).toEqual([4, 2, 1]);
});
