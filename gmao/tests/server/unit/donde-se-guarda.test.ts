import { describe, expect, it } from 'vitest';
import { type Encaje, pegaDe } from '../../../apps/server/src/features/almacen/domain/sitio.ts';

const nada: Encaje = {
  ...{ almacen: 'Central', temp_min: null, temp_max: null, peligros: [], al_min: null, al_max: null, admite: [] },
  ...{ habria: 5, cabe: null },
};
const de = (b: Partial<Encaje>) => pegaDe({ ...nada, ...b });

describe('si una cosa va bien en un almacén', () => {
  it('sin decir nada, va bien', () => {
    expect(de({})).toBeNull();
    expect(de({ al_min: -5, al_max: 40, admite: ['gas'] })).toBeNull();
  });

  it('las temperaturas del almacén tienen que caber en las de la cosa', () => {
    const correa = { temp_min: 5, temp_max: 25 };
    expect(de({ ...correa, al_min: 5, al_max: 25 })).toBeNull();
    expect(de({ ...correa, al_min: 2.5, al_max: 20 })?.pega).toBe(
      'necesita 5 °C o más, y Central puede bajar a 2,5 °C',
    );
    expect(de({ ...correa, al_min: 10, al_max: 30 })).toEqual({
      pega: 'no puede pasar de 25 °C, y Central puede subir a 30 °C',
      impide: false,
    });
    expect(de({ ...correa, al_min: 10 })?.pega).toContain('no se sabe');
  });

  it('un peligro que el almacén no admite lo impide; los que admite, no', () => {
    const disolvente = { peligros: ['inflamable', 'salud'] as const };
    expect(de({ ...disolvente, admite: ['inflamable', 'salud', 'gas'] })).toBeNull();
    expect(de({ ...disolvente, admite: ['salud'] })).toEqual({
      pega: 'es inflamable, y Central no está preparado para eso',
      impide: true,
    });
  });

  it('justo lo que cabe, cabe', () => {
    expect(de({ cabe: 5 })).toBeNull();
    expect(de({ cabe: 4.5 })?.pega).toBe('en su sitio de Central caben 4,5 y habría 5');
  });
});
