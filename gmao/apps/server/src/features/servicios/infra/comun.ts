import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { requireModulo, requirePermiso } from '../../../shared/acceso.ts';
import { fail } from '../../../shared/errors.ts';
import { param } from '../../../shared/http.ts';
import type { Estado } from '../../ordenes/domain/estados.ts';
import { apunteHistorial, buscarOrden } from '../../ordenes/infra/d1-repo.ts';

export type Orden = Awaited<ReturnType<typeof buscarOrden>>;
const ACABADA = ['terminada', 'cerrada', 'cancelada'];

/** Quien planifica, con el módulo de externos. Con `abierta`, solo mientras la orden no está terminada. */
export async function encargando(c: Context<AppEnv>, abierta = true): Promise<Orden> {
  requirePermiso(c, 'ordenes.planificar');
  requireModulo(c, 'externos');
  const o = await buscarOrden(c.env.DB, param(c), c.get('user'));
  if (abierta && ACABADA.includes(o.estado)) fail(409, 'La orden ya está terminada');
  return o;
}

export const apuntar = (c: Context<AppEnv>, o: Orden, que: string) =>
  apunteHistorial(c.env.DB, o.id, c.get('user').id, o.estado as Estado, o.estado as Estado, que);

/** El proveedor que la hace: el del contrato o la garantía y, si no hay, al que se le ha encargado. */
export async function proveedorDe(db: D1Database, orden: number): Promise<number> {
  const x = await db
    .prepare(
      `SELECT COALESCE(cb.proveedor_id, o.proveedor_id) AS id FROM ordenes o
       LEFT JOIN coberturas cb ON cb.id = o.cobertura_id
       WHERE o.id = ? AND (o.ejecucion <> 'interna' OR o.cobertura_id IS NOT NULL)`,
    )
    .bind(orden)
    .first<{ id: number | null }>();
  return x?.id ?? fail(409, 'Esta orden no la hace ningún proveedor');
}
