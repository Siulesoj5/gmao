import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { apunteDesde, sentenciaAuditoria } from '../../../shared/auditoria.ts';
import { fail } from '../../../shared/errors.ts';
import { param } from '../../../shared/http.ts';
import type { FilaOrganizacion } from './contexto.ts';

/** Lo que usan a la vez las rutas de las organizaciones y las de su configuración. */
type C = Context<AppEnv>;
export type Fila = FilaOrganizacion & {
  nivel: string;
  estado_desde: string;
  copiado: string | null;
  notas: string;
  responsable_id: number | null;
  version: number;
};

export async function todas(db: D1Database): Promise<Fila[]> {
  const { results } = await db
    .prepare(
      `SELECT id, codigo, nombre, nivel, padre_id, estado, estado_desde, entorno, origen_id, copiado, notas,
         responsable_id, version
       FROM organizaciones ORDER BY nombre`,
    )
    .all<Fila>();
  return results;
}

/** La organización, si quien llama la administra; si no, 404 (como si no existiera). */
export async function administrada(c: C, id = param(c)): Promise<{ org: Fila; filas: Fila[] }> {
  const filas = await todas(c.env.DB);
  const org = filas.find((o) => o.id === id);
  if (!org || !c.get('user').administra.includes(id)) fail(404, 'Esa organización no existe');
  return { org, filas };
}

/** Apunte de auditoría de algo hecho sobre una organización (que no tiene por qué ser en la que se trabaja). */
export const apunte = (c: C, org: Pick<Fila, 'id' | 'entorno'>, accion: string, detalle: string, motivo = '') =>
  apunteDesde(c, {
    organizacion_id: org.id,
    accion,
    detalle,
    motivo,
    modulo: 'organizaciones',
    objeto: `organizacion:${org.id}`,
    entorno: org.entorno,
  });
export const auditar = (c: C, org: Pick<Fila, 'id' | 'entorno'>, accion: string, detalle: string, motivo = '') =>
  sentenciaAuditoria(c.env.DB, apunte(c, org, accion, detalle, motivo));
