import { fail } from '../../../shared/errors.ts';
import type { Rol } from './roles.ts';

/**
 * Reglas al cambiar a una persona (Usuarios › ficha):
 * - Nadie se quita a sí mismo el rol de administrador ni se desactiva: así siempre queda alguien que gestione.
 * - La especialidad solo tiene sentido para técnicos y operadores; con otro rol se deja vacía.
 */
export interface CambioPersona {
  rol?: Rol;
  activo?: boolean;
}

export function comprobarCambio(cambio: CambioPersona, ctx: { propio: boolean }): void {
  if (ctx.propio && cambio.rol !== undefined && cambio.rol !== 'administrador') {
    fail(400, 'No puedes quitarte a ti mismo el rol de administrador');
  }
  if (ctx.propio && cambio.activo === false) fail(400, 'No puedes desactivarte a ti mismo');
}

export const llevaEspecialidad = (rol: Rol): boolean => rol === 'tecnico' || rol === 'operador';
