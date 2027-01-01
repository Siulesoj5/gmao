import { describe, expect, it } from 'vitest';
import {
  type CampoFicha,
  CAMPOS_FICHA,
  estadoDeFicha,
} from '../../../apps/server/src/features/activos/domain/ficha.ts';

const vacia = Object.fromEntries(Object.keys(CAMPOS_FICHA).map((k) => [k, null])) as Record<CampoFicha, unknown>;
const de = (a: object, sin: Record<string, string> = {}, ocultos: string[] = []) =>
  Object.fromEntries(estadoDeFicha({ ...vacia, ...a }, sin, ocultos).map((x) => [x.clave, x.estado]));

describe('qué le falta a una ficha', () => {
  it('distingue lo relleno, lo pendiente, lo que no se sabe y lo que no hace falta', () => {
    const r = de(
      { fabricante: 'Pinacho', modelo: '' },
      { anio: 'desconocido', numero_serie: 'no_aplica', foto_id: 'x' },
    );
    expect(r).toMatchObject({
      ...{ fabricante: 'relleno', modelo: 'pendiente', anio: 'desconocido' },
      ...{ numero_serie: 'no_aplica', foto_id: 'pendiente' },
    });
  });
  it('lo que se rellena después manda sobre lo dicho, y lo restringido no se enseña', () => {
    const r = de({ anio: 1998, numero_serie: 'SN' }, { anio: 'desconocido' }, ['numero_serie']);
    expect(r.anio).toBe('relleno');
    expect('numero_serie' in r).toBe(false);
  });
});
