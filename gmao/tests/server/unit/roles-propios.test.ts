import { describe, expect, it } from 'vitest';
import { ApiException } from '../../../apps/server/src/shared/errors.ts';
import {
  comprobarAjustesRol,
  evaluarPermisos,
  permisosDe,
  permisosDeRolPropio,
} from '../../../apps/server/src/features/usuarios/domain/roles.ts';

/** Reglas de los roles propios, sin base de datos. */
const estado = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    return e instanceof ApiException ? e.status : -1;
  }
  return 0;
};

describe('roles propios', () => {
  it('dan los permisos de la plantilla, sin los quitados y con los añadidos', () => {
    const p = permisosDeRolPropio('operador', { anadidos: ['ordenes.ver_todas'], quitados: ['produccion.registrar'] });
    expect(new Set(p)).toEqual(
      new Set([...permisosDe('operador').filter((x) => x !== 'produccion.registrar'), 'ordenes.ver_todas']),
    );
    expect(p).toContain('ordenes.ver_todas');
    expect(p).not.toContain('produccion.registrar');
    // Sin cambios, lo mismo que la plantilla; y la plantilla no cambia.
    expect(permisosDeRolPropio('tecnico', { anadidos: [], quitados: [] })).toEqual(permisosDe('tecnico'));
    expect(permisosDe('operador')).toContain('produccion.registrar');
  });

  it('los cambios se comprueban y explican', () => {
    expect(
      comprobarAjustesRol('tecnico', [
        { permiso: 'costes.ver', concedido: true },
        { permiso: 'almacen.consumir', concedido: false },
      ]),
    ).toEqual({ anadidos: ['costes.ver'], quitados: ['almacen.consumir'] });
    expect(estado(() => comprobarAjustesRol('tecnico', [{ permiso: 'ordenes.ejecutar', concedido: true }]))).toBe(400);
    expect(estado(() => comprobarAjustesRol('tecnico', [{ permiso: 'costes.ver', concedido: false }]))).toBe(400);
    expect(estado(() => comprobarAjustesRol('tecnico', [{ permiso: 'nada.de.nada', concedido: true }]))).toBe(400);
    expect(estado(() => comprobarAjustesRol('tecnico', [{ permiso: 'derechos.gestionar', concedido: true }]))).toBe(
      409,
    );
  });

  it('al evaluar, el rol propio cuenta como origen y una prohibición sigue mandando', () => {
    const e = evaluarPermisos({
      rol: 'tecnico',
      rolPropio: { id: 7, nombre: 'Técnico con costes', anadidos: ['costes.ver'], quitados: ['almacen.consumir'] },
      enSuRama: true,
      alcances: [],
      soporte: false,
      propios: [{ permiso: 'ordenes.avisar', concedido: false }],
    });
    expect(e.permisos).toContain('costes.ver');
    expect(e.permisos).not.toContain('almacen.consumir');
    expect(e.permisos).not.toContain('ordenes.avisar');
    expect(e.origenes['costes.ver']).toEqual([{ tipo: 'rol_propio', rol_id: 7, nombre: 'Técnico con costes' }]);
    // Fuera de su rama, el rol propio no da nada.
    expect(
      evaluarPermisos({
        rol: 'tecnico',
        rolPropio: { id: 7, nombre: 'x', anadidos: ['costes.ver'], quitados: [] },
        enSuRama: false,
        alcances: [],
        soporte: false,
        propios: [],
      }).permisos,
    ).toEqual([]);
  });
});
