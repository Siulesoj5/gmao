import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos, orgDe } from '../../../shared/acceso.ts';
import { reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { faltasEnMaquina } from '../../habilitaciones/infra/comprobar.ts';
import { listarAsignables } from './d1-repo.ts';

/**
 * A quién se puede asignar una orden. Lo usa quien planifica (responsable), que no gestiona personas y por eso no
 * puede ver la lista completa de /api/usuarios. Se monta en /api/asignables.
 */
export const asignables = new Hono<AppEnv>();
asignables.use('*', conPermiso('ordenes.planificar'));

/**
 * Las personas de la organización que pueden recibir órdenes. Con `activo_id`, dice además a cada una qué
 * habilitaciones le faltan para esa máquina (si le falta alguna, no se le puede asignar).
 */
asignables.get('/', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const personas = await listarAsignables(db, orgDe(u));
  const activoId = Number(c.req.query('activo_id')) || null;
  if (
    activoId !== null &&
    !(await db
      .prepare(`SELECT 1 FROM activos a WHERE a.id = ? AND ${filtroActivos(u)}`)
      .bind(activoId)
      .first())
  )
    fail(404, 'Ese activo no existe');
  const faltas = activoId
    ? await faltasEnMaquina(
        db,
        activoId,
        personas.map((p) => p.id),
        new Date().toISOString().slice(0, 10),
      )
    : new Map<number, string[]>();
  return reply<'getAsignables'>(
    c,
    personas.map(({ ausencia, ...p }) => {
      const [desde, hasta] = ausencia?.split(' ') ?? [];
      return { ...p, le_falta: faltas.get(p.id) ?? [], no_esta: desde && hasta ? { desde, hasta } : null };
    }),
  );
});
