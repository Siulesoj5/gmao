import { describe, expect, it } from 'vitest';
import { escritosAMano } from '#lib/features/modelos/tecnicos.ts';

const maquina = (fabricante: string, modelo: string, clase_id: number | null, modelo_id: number | null = null) => ({
  fabricante,
  modelo,
  clase_id,
  modelo_id,
});

describe('modelos escritos a mano en las máquinas', () => {
  it('junta los iguales aunque cambien mayúsculas o tildes, y deja fuera los que ya están en la tabla', () => {
    expect(
      escritosAMano([
        maquina('Haas', 'VF-2', 3),
        maquina('HAAS', 'vf-2 ', 3),
        maquina('Pinacho', 'S-90', 1),
        maquina('Pinacho', 'S-90', 2),
        maquina('Haas', 'ST-10', 1, 7),
        maquina('', 'Sin fabricante', 1),
        maquina('Lagun', '', 1),
      ]),
    ).toEqual([
      { fabricante: 'Haas', nombre: 'VF-2', clase_id: 3, maquinas: 2 },
      { fabricante: 'Pinacho', nombre: 'S-90', clase_id: null, maquinas: 2 },
    ]);
  });
});
