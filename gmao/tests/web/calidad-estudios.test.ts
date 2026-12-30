import { describe, expect, it } from 'vitest';
import { leerFilas, tramos, veredicto } from '#lib/features/calidad/estudios.ts';

describe('estudios de proceso en pantalla', () => {
  it('lee lo pegado de una hoja de cálculo', () => {
    expect(leerFilas('10,5\t10.6\r\n\n 11 ; 12\n-0,3')).toEqual([[10.5, 10.6], [11, 12], [-0.3]]);
    expect(leerFilas('10 x\n1,2,3')).toEqual([[10, null], [null]]);
  });
  it('reparte en tramos sin perder ninguna', () => {
    const r = tramos([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(r).toHaveLength(4);
    expect(r.map((t) => t.cuantos)).toEqual([2, 2, 2, 2]);
    expect(tramos([5, 5])).toEqual([{ desde: 5, hasta: 5, cuantos: 2 }]);
  });
  it('no da nada por bueno si hay motivos para dudar', () => {
    const c = {
      n: 100,
      media: 5,
      minimo: 1,
      maximo: 9,
      sigma_dentro: 1,
      sigma_total: 1,
      cp: 2,
      cpk: 2,
      pp: 2,
      ppk: 1.4,
    };
    expect(veredicto({ ...c, avisos: ['pocos'] }, 1)!.tono).toBe('aviso');
    expect(veredicto({ ...c, avisos: [] }, 1.33)!.tono).toBe('bien');
    expect(veredicto({ ...c, avisos: [] }, 1.67)!.tono).toBe('alerta');
    expect(veredicto({ ...c, avisos: [] }, null)).toBeNull();
  });
});
