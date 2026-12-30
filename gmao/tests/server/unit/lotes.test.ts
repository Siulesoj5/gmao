import { describe, expect, it } from 'vitest';
import { leerLotes, motivoNoUsar } from '../../../apps/server/src/features/almacen/domain/lotes.ts';

describe('lotes que entran', () => {
  it('suman lo que entra; con uno solo no hace falta repetir la cantidad', () => {
    expect(leerLotes([{ codigo: 'L1' }], 'lote', 5, 'X')).toMatchObject([{ codigo: 'L1', cantidad: 5 }]);
    const dos = [
      { codigo: 'L1', cantidad: 0.1 },
      { codigo: 'L2', cantidad: 0.2 },
    ];
    expect(leerLotes(dos, 'lote', 0.3, 'X')).toHaveLength(2);
    expect(() => leerLotes(dos, 'lote', 0.4, 'X')).toThrow('suman 0.3 y entran 0.4');
    expect(() => leerLotes([], 'lote', 1, 'X')).toThrow('Falta el lote de X');
    expect(() => leerLotes([{ codigo: 'L1' }], 'no', 1, 'X')).toThrow('no se lleva por lotes');
  });

  it('con número de serie, uno por pieza y sin repetir', () => {
    expect(() => leerLotes([{ codigo: 'S1' }], 'serie', 2, 'X')).toThrow('Entran 2 de X y hay 1');
    expect(() => leerLotes([{ codigo: 'S1' }, { codigo: 's1' }], 'serie', 2, 'X')).toThrow('repetido');
  });

  it('el día en que caduca todavía vale', () => {
    const l = { retirado: '', caduca: '2027-03-31' };
    expect(motivoNoUsar(l, '2027-03-31')).toBeNull();
    expect(motivoNoUsar(l, '2027-04-01')).toBe('está caducado');
    expect(motivoNoUsar({ retirado: 'Poros', caduca: null }, '2027-04-01')).toBe('está retirado: Poros');
  });
});
