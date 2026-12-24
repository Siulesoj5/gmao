import type { Context } from 'hono';
import type { AppEnv } from '../env.ts';
import type { Modulo } from '../features/organizaciones/domain/herencia.ts';
import { MODULOS } from '../features/organizaciones/domain/herencia.ts';
import type { Permiso } from '../features/usuarios/domain/roles.ts';
import { fail } from './errors.ts';
import type { SessionUser } from './user.ts';

/**
 * ¿Tiene la persona este permiso en la organización en la que trabaja? Los permisos se calculan en cada petición
 * (rol, alcances de administración, soporte y permisos propios): ver features/usuarios/domain/roles.ts.
 */
export const tiene = (u: Pick<SessionUser, 'permisos'>, permiso: Permiso): boolean => u.permisos.includes(permiso);

/** Las rutas llaman a `requirePermiso(c, '…')` al principio. */
export function requirePermiso(c: Context<AppEnv>, permiso: Permiso): void {
  if (!tiene(c.get('user'), permiso)) fail(403, 'No tienes permiso para esto');
}

/** ¿Trabaja la persona en un entorno de prueba (una copia de una organización real)? */
export const enPrueba = (u: Pick<SessionUser, 'org'>): boolean => u.org?.entorno === 'prueba';

/**
 * Para lo que cambia un catálogo común a toda la instalación (repuestos y herramientas, gamas): desde un entorno de
 * prueba no se puede, porque lo cambiaría también para las organizaciones reales.
 */
export function requireCatalogoComun(c: Context<AppEnv>): void {
  const u = c.get('user');
  if (enPrueba(u))
    fail(403, 'En un entorno de prueba no se cambian los catálogos comunes: cambiaría también los datos reales');
  if (u.derecho.ficticia)
    fail(
      403,
      'En una organización de formación o de demostración no se cambian los catálogos comunes: cambiaría también los datos reales',
    );
}

/** Para lo que es de un módulo pero no tiene una ruta propia (por ejemplo, sacar repuestos para una orden). */
export function requireModulo(c: Context<AppEnv>, modulo: Modulo): void {
  const u = c.get('user');
  if (!u.modulos[modulo]) fail(403, motivoModuloCerrado(u, modulo));
}

/**
 * Por qué no se puede usar un módulo: porque no entra en el derecho de uso de la organización (aunque se tenga el
 * permiso) o porque no está activado en su configuración.
 */
export function motivoModuloCerrado(u: Pick<SessionUser, 'derecho'>, modulo: Modulo): string {
  return u.derecho.modulos !== null && !u.derecho.modulos.includes(modulo)
    ? `El módulo «${MODULOS[modulo].nombre}» no entra en el derecho de uso de esta organización`
    : `El módulo «${MODULOS[modulo].nombre}» no está activado en esta organización`;
}

/** La organización en la que trabaja la persona (0 si no tiene ninguna: no ve nada). */
export const orgDe = (u: Pick<SessionUser, 'org'>): number => Number(u.org?.id ?? 0);

/**
 * Condición SQL de las máquinas que ve la persona: las de su organización y, si tiene permisos por activo, solo esas.
 * Solo lleva números sacados del servidor, así que se puede meter en la consulta sin parámetros.
 */
export function filtroActivos(u: Pick<SessionUser, 'org' | 'activos'>, alias = 'a'): string {
  const base = `${alias}.organizacion_id = ${orgDe(u)}`;
  if (!u.activos) return `(${base})`;
  return `(${base} AND ${alias}.id IN (${u.activos.map((id) => Math.trunc(Number(id)) || 0).join(', ') || '0'}))`;
}

/** Condición SQL de las filas de la organización en la que trabaja la persona. */
export const filtroOrg = (u: Pick<SessionUser, 'org'>, alias: string): string =>
  `${alias}.organizacion_id = ${orgDe(u)}`;

/** Middleware para montar delante de todas las rutas de una funcionalidad. */
export const conPermiso =
  (permiso: Permiso) =>
  async (c: Context<AppEnv>, next: () => Promise<void>): Promise<void> => {
    requirePermiso(c, permiso);
    await next();
  };
