import { describe, expect, it } from 'vitest';
import { RATOS } from '../../../apps/web/src/lib/features/notificaciones/aplazar.ts';

describe('cuándo vuelve un aviso', () => {
  it('mañana y el lunes, a las ocho; en lunes, el de la semana siguiente', () => {
    const viernes = new Date(2027, 0, 1, 17, 30);
    expect(RATOS.manana.hasta(viernes)).toEqual(new Date(2027, 0, 2, 8));
    expect(RATOS.lunes.hasta(viernes)).toEqual(new Date(2027, 0, 4, 8));
    expect(RATOS.lunes.hasta(new Date(2027, 0, 3, 9))).toEqual(new Date(2027, 0, 4, 8));
    expect(RATOS.lunes.hasta(new Date(2027, 0, 4, 9))).toEqual(new Date(2027, 0, 11, 8));
    expect(RATOS.horas.hasta(viernes)).toEqual(new Date(2027, 0, 1, 21, 30));
  });
});
