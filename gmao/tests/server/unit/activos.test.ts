import { describe, expect, it } from 'vitest';
import { camposActivo, codigoActivo, horasDeUso } from '../../../apps/server/src/features/activos/domain/reglas.ts';

describe('reglas de los activos', () => {
  it('el código va en mayúsculas y sin espacios (es lo que lleva la etiqueta QR)', () => {
    expect(codigoActivo(' tor-01 ')).toBe('TOR-01');
    expect(() => codigoActivo('TOR 01')).toThrow('letras, números');
  });

  it('por defecto la criticidad es B y el estado «en servicio»', () => {
    expect(camposActivo({ codigo: 'F1', nombre: 'Fresadora' })).toMatchObject({ criticidad: 'B', estado: 'servicio' });
    expect(() => camposActivo({ codigo: 'F1', nombre: 'Fresadora', criticidad: 'Z' })).toThrow();
  });

  it('las horas de uso de una sesión van de 0,1 a 24 y se redondean a la centésima', () => {
    expect(horasDeUso(1.234)).toBe(1.23);
    expect(() => horasDeUso(0)).toThrow();
    expect(() => horasDeUso(25)).toThrow();
    expect(() => horasDeUso(undefined)).toThrow('Faltan las horas');
  });
});
