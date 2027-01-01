import { orgDe } from '../../../shared/acceso.ts';
import { fail } from '../../../shared/errors.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { personasCon } from '../../notificaciones/infra/notificar.ts';
import { ajustesDe } from '../../organizaciones/infra/ajustes.ts';
import type { FilaOrden } from './d1-repo.ts';

/**
 * Quién puede dar por bueno el trabajo de una orden. Quien no ha trabajado en ella, siempre. Quien sí, según lo que pida
 * la organización: en todas, o solo en las que tienen peligro, permiso de trabajo o son una inspección obligatoria.
 */
export type Validacion = 'libre' | 'otra' | 'explicar';

/** Las personas que han trabajado en la orden ?1: la asignada, las que ayudan y las que han apuntado horas. */
const TRABAJARON = `SELECT asignado_id FROM ordenes WHERE id = ?1 AND asignado_id IS NOT NULL
  UNION SELECT usuario_id FROM orden_ayudantes WHERE orden_id = ?1 UNION SELECT usuario_id FROM orden_partes WHERE orden_id = ?1`;

/** La orden `o` tiene peligro, permiso de trabajo o es una inspección obligatoria. */
export const DELICADA = `(o.riesgo = 1 OR o.permiso <> ''
  OR EXISTS (SELECT 1 FROM planes p WHERE p.id = o.plan_id AND p.tipo_inspeccion IS NOT NULL))`;

/** «explicar»: nadie más puede validarla, así que vale la misma persona si dice por qué. */
export async function validacionDe(db: D1Database, u: SessionUser, o: FilaOrden): Promise<Validacion> {
  const ajustes = await ajustesDe(db, orgDe(u));
  const siempre = ajustes.validar_otra_persona === '1';
  if (!siempre && ajustes.validar_con_peligro !== '1') return 'libre';
  const x = (await db
    .prepare(`SELECT ?2 IN (${TRABAJARON}) AS trabajo, ${DELICADA} AS delicada FROM ordenes o WHERE o.id = ?1`)
    .bind(o.id, u.id)
    .first<{ trabajo: 0 | 1; delicada: 0 | 1 }>())!;
  if (!x.trabajo || (!siempre && !x.delicada)) return 'libre';
  if (siempre) return 'otra';
  const con = personasCon('ordenes.planificar', orgDe(u));
  const hay = await db
    .prepare(`SELECT 1 FROM ${con.desde} AND u.id NOT IN (${TRABAJARON.replaceAll('?1', '?')}) LIMIT 1`)
    .bind(...con.valores, o.id, o.id, o.id)
    .first();
  return hay ? 'otra' : 'explicar';
}

export async function exigirValidacion(
  db: D1Database,
  u: SessionUser,
  o: FilaOrden,
  comentario: string,
): Promise<void> {
  const v = await validacionDe(db, u, o);
  if (v === 'otra') fail(403, 'Has trabajado en esta orden: la valida otra persona');
  if (v === 'explicar' && !comentario)
    fail(409, 'Este trabajo es delicado y lo has hecho tú: explica en el comentario cómo has comprobado que está bien');
}
