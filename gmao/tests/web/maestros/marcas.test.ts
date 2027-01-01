import { expect, it } from 'vitest';
import { juntarOpciones, loQueHay, vigente } from '../../../apps/web/src/lib/features/maestros/marcas.ts';

it('propone la marca con ficha en lugar de sus otras formas de escribirla', () => {
  const r = juntarOpciones(
    ['S.K.F', 'FAG', 'Ina'],
    [
      { nombre: 'SKF', nombres: ['S K F'], activo: 1 },
      { nombre: 'INA', nombres: [], activo: 0 },
    ],
  );
  expect(r.opciones).toEqual(['FAG', 'Ina', 'SKF']);
  expect(r.otros).toEqual({ SKF: ['S K F'] });
});

it('dice lo que hay de una marca y si un proveedor la lleva hoy', () => {
  expect(loQueHay({ maquinas: 1, repuestos: 3, modelos: 0, documentos: 2 })).toBe(
    '1 máquina, 3 repuestos y 2 documentos',
  );
  expect(loQueHay({ maquinas: 0, repuestos: 0, modelos: 0, documentos: 0 })).toBe('Nada todavía');
  expect(vigente({ desde: '2026-01-01', hasta: '2026-12-31' }, '2026-12-31')).toBe(true);
  expect(vigente({ desde: null, hasta: '2026-12-31' }, '2027-01-01')).toBe(false);
});
