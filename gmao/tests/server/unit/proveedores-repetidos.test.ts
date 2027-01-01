import { describe, expect, it } from 'vitest';
import { parejas } from '../../../apps/server/src/features/proveedores/domain/repetidos.ts';

const p = (id: number, nombre: string, mas: object = {}) => ({
  ...{ id, nombre, nif: '', telefono: '', email: '', web: '' },
  ...mas,
});
const ver = (l: ReturnType<typeof p>[], fuera: { a_id: number; b_id: number }[] = []) =>
  parejas(l, fuera).map((x) => [x.a.id, x.b.id, x.porque]);

describe('proveedores que parecen el mismo', () => {
  it('por el NIF, por el nombre sin la forma jurídica o por cómo se les llama', () => {
    expect(
      ver([
        p(1, 'Rodasur', { telefono: '+34 961 234 567' }),
        p(2, 'RODASUR, S.L.'),
        p(3, 'Otro taller', { telefono: '961234567' }),
        p(4, 'Gruas Pons', { nif: 'ESB12345674' }),
        p(5, 'Pons e hijos', { nif: 'B-12345674' }),
        p(6, 'Uno', { web: 'https://www.pons.es/' }),
        p(7, 'Dos', { web: 'http://pons.es' }),
        p(8, 'Nada que ver'),
      ]),
    ).toEqual([
      [4, 5, 'nif'],
      [1, 2, 'nombre'],
      [1, 3, 'contacto'],
      [6, 7, 'contacto'],
    ]);
  });

  it('con dos NIF distintos son dos empresas, y las separadas no vuelven a salir', () => {
    const dos = [p(1, 'Pérez', { nif: '12345678Z' }), p(2, 'Perez SL', { nif: 'B12345674' })];
    expect(ver(dos)).toEqual([]);
    const iguales = [p(9, 'Pérez'), p(2, 'Perez SL')];
    expect(ver(iguales)).toEqual([[9, 2, 'nombre']]);
    expect(ver(iguales, [{ a_id: 2, b_id: 9 }])).toEqual([]);
  });
});
