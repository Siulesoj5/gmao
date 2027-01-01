import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { tiene } from '../../../shared/acceso.ts';
import { esAyudante, type FilaOrden } from './d1-repo.ts';

/** ¿Puede esta persona ver la orden? Quien ve todas, o quien la pidió, la tiene asignada o ayuda en ella. */
export async function puedeVer(c: Context<AppEnv>, o: FilaOrden): Promise<boolean> {
  const u = c.get('user');
  return (
    tiene(u, 'ordenes.ver_todas') ||
    o.solicitante_id === u.id ||
    o.asignado_id === u.id ||
    (await esAyudante(c.env.DB, o.id, u.id)) ||
    // A quien se le pasó el aviso o se le dejó algo pendiente.
    Boolean(
      await c.env.DB.prepare(
        `SELECT 1 FROM orden_rechazos WHERE orden_id = ?1 AND persona_id = ?2
         UNION SELECT 1 FROM orden_condiciones WHERE orden_id = ?1 AND responsable_id = ?2`,
      )
        .bind(o.id, u.id)
        .first(),
    )
  );
}

/** ¿Trabaja esta persona en la orden? La asignada, quien ayuda o quien planifica. */
export async function trabajaEn(c: Context<AppEnv>, o: FilaOrden): Promise<boolean> {
  const u = c.get('user');
  return tiene(u, 'ordenes.planificar') || o.asignado_id === u.id || (await esAyudante(c.env.DB, o.id, u.id));
}
