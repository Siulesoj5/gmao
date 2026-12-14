import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso } from '../../../shared/acceso.ts';
import { reply } from '../../../shared/contract.ts';
import { listarAsignables } from './d1-repo.ts';

/**
 * A quién se puede asignar una orden. Lo usa quien planifica (responsable), que no gestiona personas y por eso no
 * puede ver la lista completa de /api/usuarios. Se monta en /api/asignables.
 */
export const asignables = new Hono<AppEnv>();
asignables.use('*', conPermiso('ordenes.planificar'));

asignables.get('/', async (c) => reply<'getAsignables'>(c, await listarAsignables(c.env.DB)));
