import { expect, it } from 'vitest';
import { enPalabras, nombreMes, type SaleMal } from '#lib/features/costes/sale-mal.ts';

const d = (x: Partial<SaleMal>) =>
  ({
    total: 0,
    recuperado: 0,
    de_clientes: 0,
    averias: 0,
    resto: 0,
    partes: { arreglar: 300, repetidas: 200, gastos: 90, material: 10 },
    ...x,
  }) as SaleMal;

it('dice cuánto supone del gasto de mantenimiento, lo que volvió y lo que vio un cliente', () => {
  expect(enPalabras(d({}))).toBe('Nada de lo apuntado en este tiempo.');
  expect(enPalabras(d({ total: 600, averias: 1500, resto: 500, recuperado: 50, de_clientes: 200 }))).toMatch(
    /^De cada 100 € gastados en órdenes, 25 han sido por esto\. Han vuelto 50\s€\. 200\s€ son de cosas que vio un cliente\.$/,
  );
  expect(nombreMes('2026-05')).toBe('may 2026');
});
