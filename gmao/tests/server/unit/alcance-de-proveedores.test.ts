import { describe, expect, it } from 'vitest';
import { queVale, type Regla } from '../../../apps/server/src/features/proveedores/domain/alcance.ts';

const M = { id: 7, clase_id: 3, fabricante: 'Danobat', modelo: 'LT-400' };
const regla = (r: Partial<Regla>): Regla => ({
  ...{ activo_id: null, clase_id: null, fabricante: '', modelo: '', especialidad: '', trato: 'preferente' },
  ...r,
});

describe('qué regla vale', () => {
  it('manda la más concreta', () => {
    const clase = regla({ clase_id: 3, trato: 'excluido' });
    const marca = regla({ fabricante: 'DANOBAT ', trato: 'alternativo' });
    const modelo = regla({ fabricante: 'danobat', modelo: 'lt-400' });
    const maquina = regla({ activo_id: 7, trato: 'excluido' });
    expect(queVale([clase], M)).toBe(clase);
    expect(queVale([clase, marca], M)).toBe(marca);
    expect(queVale([modelo, clase, marca], M)).toBe(modelo);
    expect(queVale([modelo, maquina, marca], M)).toBe(maquina);
  });

  it('lo que es de otra máquina, otra clase u otro modelo no cuenta', () => {
    const otras = [regla({ activo_id: 8 }), regla({ clase_id: 4 }), regla({ fabricante: 'Danobat', modelo: 'X' })];
    expect(queVale(otras, M)).toBeNull();
    expect(queVale([regla({ clase_id: 3 })], { ...M, clase_id: null })).toBeNull();
  });

  it('la de una especialidad solo vale para esa, y ahí gana a la general', () => {
    const general = regla({ clase_id: 3 });
    const electrica = regla({ clase_id: 3, especialidad: 'electrica', trato: 'excluido' });
    expect(queVale([electrica, general], M)).toBe(general);
    expect(queVale([general, electrica], M, 'electrica')).toBe(electrica);
    expect(queVale([electrica], M, 'mecanica')).toBeNull();
  });
});
