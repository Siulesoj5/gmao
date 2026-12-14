import type { Context } from 'hono';
import type { AppEnv } from '../env.ts';
import { type Permiso, puede } from '../features/usuarios/domain/roles.ts';
import { fail } from './errors.ts';

/** Las rutas llaman a `requirePermiso(c, '…')` al principio. La matriz está en features/usuarios/domain/roles.ts. */
export function requirePermiso(c: Context<AppEnv>, permiso: Permiso): void {
  if (!puede(c.get('user').rol, permiso)) fail(403, 'No tienes permiso para esto');
}

/** Middleware para montar delante de todas las rutas de una funcionalidad. */
export const conPermiso =
  (permiso: Permiso) =>
  async (c: Context<AppEnv>, next: () => Promise<void>): Promise<void> => {
    requirePermiso(c, permiso);
    await next();
  };
