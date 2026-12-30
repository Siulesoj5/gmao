import { expect, it } from 'vitest';
import { enPalabras, type FichaMedicion, hojaDe, leer, pegar } from '#lib/features/instrumentos/medicion.ts';

const forma = { tipo: 'repetir' as const, personas: ['A', 'B'], piezas: 3, repeticiones: 2 };

it('cada medida tiene su casilla', () => {
  const h = hojaDe(forma);
  expect(h.columnas).toEqual(['A, 1.ª vez', 'A, 2.ª vez', 'B, 1.ª vez', 'B, 2.ª vez']);
  expect(h.filas[1]!.claves).toEqual(['1:0:0', '1:0:1', '1:1:0', '1:1:1']);
  expect(hojaDe({ ...forma, tipo: 'sesgo', repeticiones: 4 }).filas.map((f) => f.claves)).toEqual([
    ...[['0:0:0'], ['0:0:1'], ['0:0:2'], ['0:0:3']],
  ]);
  expect(hojaDe({ ...forma, tipo: 'estabilidad', personas: [], piezas: 60 }, 2).filas).toHaveLength(2);
});

it('lo pegado va desde la casilla, y lo que no cabe se queda fuera', () => {
  expect(pegar(hojaDe(forma), '1:1:0', '1,5\t2\t3\r\n4\t5\r\n6\r\n')).toEqual({
    ...{ '1:1:0': '1,5', '1:1:1': '2', '2:1:0': '4', '2:1:1': '5' },
  });
});

it('lo vacío no cuenta y lo que no es un número se marca', () => {
  expect(leer({ '0:0:0': '1,5', '0:0:1': ' ', '0:1:0': 'uno' }, null)).toEqual({
    medidas: [{ pieza: 0, persona: 0, repeticion: 0, valor: 1.5, fecha: null }],
    mal: ['0:1:0'],
  });
});

it('lo dice en una frase, con lo que más pesa', () => {
  const repetir = {
    ...{ repetibilidad: 1, reproducibilidad: 2, interaccion: 0, conjunta: 2.2, piezas: 3, total: 4 },
    ...{ p_interaccion: 1, sobre_total: 55, sobre_tolerancia: null, categorias: 1, veredicto: 'mal', pocos: true },
  };
  const r = enPalabras({ repetir, sesgo: null, estabilidad: null } as unknown as FichaMedicion)!;
  expect(r).toMatchObject({ tono: 'alerta', titulo: 'No sale igual' });
  expect(r.texto).toContain('quién mide');
  expect(r.pocos).not.toBe('');
  expect(enPalabras({ repetir: null, sesgo: null, estabilidad: null } as FichaMedicion)).toBeNull();
});
