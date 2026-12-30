import { describe, expect, it } from 'vitest';
import { ApiException } from '../../../apps/server/src/shared/errors.ts';
import {
  comprobarEscritura,
  limitesDe,
  ocultar,
  type Restriccion,
  vigentes,
} from '../../../apps/server/src/features/restricciones/domain/reglas.ts';

/** Reglas de las restricciones por campo, sin base de datos. Organizaciones: 1 › 2 › 3. */
const r = (organizacion_id: number, campo: string, ver: Restriccion['ver'], cambiar: Restriccion['cambiar']) => ({
  organizacion_id,
  recurso: 'activos',
  campo,
  ver,
  cambiar,
});
const estado = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return e instanceof ApiException ? e.status : -1;
  }
  return 0;
};

describe('restricciones por campo', () => {
  it('vale la de la organización más cercana de la cadena', () => {
    const todas = [
      r(1, 'numero_serie', 'costes.ver', null),
      r(2, 'numero_serie', null, 'activos.editar'),
      r(9, 'valor_reposicion', 'costes.ver', null),
    ];
    expect(vigentes(todas, [3, 2, 1])).toEqual([r(2, 'numero_serie', null, 'activos.editar')]);
    expect(vigentes(todas, [1])).toEqual([r(1, 'numero_serie', 'costes.ver', null)]);
    expect(vigentes(todas, [5])).toEqual([]);
  });

  it('sin permiso para verlo tampoco se cambia; se oculta con su vacío', () => {
    const l = limitesDe(
      'activos',
      [r(1, 'numero_serie', 'costes.ver', null), r(1, 'valor_reposicion', null, 'costes.gestionar')],
      ['activos.editar'],
    );
    expect(l).toEqual({ ocultos: ['numero_serie'], fijos: ['numero_serie', 'valor_reposicion'] });
    expect(ocultar('activos', [{ id: 1, numero_serie: 'SN-1', valor_reposicion: 10 }], l)).toEqual([
      { id: 1, numero_serie: '', valor_reposicion: 10 },
    ]);
    // Con los dos permisos, nada.
    expect(
      limitesDe(
        'activos',
        [r(1, 'numero_serie', 'costes.ver', 'costes.gestionar')],
        ['costes.ver', 'costes.gestionar'],
      ),
    ).toEqual({ ocultos: [], fijos: [] });
  });

  it('lo que llega igual a lo que se le enseñó se queda como estaba; otra cosa es 403', () => {
    const l = { ocultos: ['numero_serie'], fijos: ['numero_serie', 'valor_reposicion'] };
    const actual = { numero_serie: 'SN-1', valor_reposicion: 10 };
    expect(
      comprobarEscritura('activos', { nombre: 'Nuevo', numero_serie: '', valor_reposicion: 10 }, actual, l),
    ).toEqual({
      nombre: 'Nuevo',
      numero_serie: 'SN-1',
      valor_reposicion: 10,
    });
    expect(estado(() => comprobarEscritura('activos', { numero_serie: 'SN-1' }, actual, l))).toBe(403);
    expect(estado(() => comprobarEscritura('activos', { valor_reposicion: 11 }, actual, l))).toBe(403);
    // En un alta, solo vacío.
    expect(comprobarEscritura('activos', { numero_serie: '', valor_reposicion: null }, null, l)).toEqual({
      numero_serie: '',
      valor_reposicion: null,
    });
    expect(estado(() => comprobarEscritura('activos', { valor_reposicion: 5 }, null, l))).toBe(403);
  });
});
