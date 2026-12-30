import { expect, it } from 'vitest';
import { cambio } from '#lib/features/proveedores/valoracion.ts';

it('compara con la última valoración aprobada, no con una propuesta', () => {
  const h = (nota: number, estado: 'propuesta' | 'aprobada') => ({
    ...{ id: 1, nota, estado, recomendacion: 'mantener' as const, hasta: '2026-01-01' },
  });
  expect(cambio({ nota: 80, hechas: [h(70, 'aprobada'), h(20, 'propuesta')] })).toBe(10);
  expect(cambio({ nota: 80, hechas: [h(80.3, 'aprobada')] })).toBe(0);
  expect(cambio({ nota: null, hechas: [h(70, 'aprobada')] })).toBeNull();
  expect(cambio({ nota: 80, hechas: [] })).toBeNull();
});
