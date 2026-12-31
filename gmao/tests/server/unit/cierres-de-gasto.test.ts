import { expect, it } from 'vitest';
import { conCierres } from '../../../apps/server/src/features/costes/domain/cierres.ts';

const g = (externo: number, repuestos = 0) => ({ mano_obra: 0, repuestos, otros_materiales: 0, externo });
const ver = (r: ReturnType<typeof conCierres>) => r.meses.map((m) => [m.total, m.ajuste, m.cerrado]);

it('un mes cerrado no cambia: lo que llega tarde cuenta en el primero sin cerrar', () => {
  // Enero se cerró con 100 y ahora tiene 130: los 30 pasan a febrero, que llevaba 50.
  const r = conCierres([g(130), g(50), g(20)], [{ ...g(100), ajuste: 0 }]);
  expect(ver(r)).toEqual([
    [100, 0, true],
    [80, 30, false],
    [20, 0, false],
  ]);
  expect(r.despues).toBe(0);
  // Febrero se cierra con esos 80: el ajuste ya está dentro y no se cuenta dos veces.
  const s = conCierres(
    [g(130), g(50), g(20)],
    [
      { ...g(100), ajuste: 0 },
      { ...g(80), ajuste: 30 },
    ],
  );
  expect(ver(s)).toEqual([
    [100, 0, true],
    [80, 30, true],
    [20, 0, false],
  ]);
});

it('un cambio de partida no cambia el total, y con todo cerrado lo de después va aparte', () => {
  const r = conCierres([g(60, 40), g(0)], [{ ...g(100), ajuste: 0 }]);
  expect(r.meses[1]).toMatchObject({ externo: -40, repuestos: 40, total: 0, ajuste: 0 });
  expect(conCierres([g(110)], [{ ...g(100), ajuste: 0 }]).despues).toBe(10);
});
