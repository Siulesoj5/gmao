import { expect, it } from 'vitest';
import { capitulos, diferencias } from '../../../apps/web/src/lib/features/costes/trabajos.ts';

const linea = (concepto: string, cantidad: number, precio: number, capitulo = '') => ({
  ...{ concepto, cantidad, precio, capitulo, importe: cantidad * precio },
});

it('cada capítulo suma sus líneas', () => {
  const l = [linea('a', 2, 5, 'Uno'), linea('b', 1, 3, 'Dos'), linea('c', 1, 4, 'Uno')];
  expect(capitulos(l).map((c) => [c.nombre, c.lineas.length, c.total])).toEqual([
    ['Uno', 2, 14],
    ['Dos', 1, 3],
  ]);
});

it('dice qué entra, qué sale y qué cambia entre dos versiones', () => {
  const antes = [linea('igual', 1, 1), linea('sube', 1, 10), linea('sale', 1, 7), linea('igual', 2, 2)];
  const despues = [linea('igual', 1, 1), linea('sube', 2, 10), linea('igual', 2, 2), linea('entra', 1, 9)];
  expect(diferencias(antes, despues)).toEqual([
    { concepto: 'sube', que: 'cambiada', antes: 10, despues: 20 },
    { concepto: 'entra', que: 'nueva', antes: null, despues: 9 },
    { concepto: 'sale', que: 'quitada', antes: 7, despues: null },
  ]);
});
