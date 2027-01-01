import { orgDe, tiene } from '../../../shared/acceso.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { valeHoy } from '../domain/documento.ts';

/** Quien prepara o aprueba documentos ve también los borradores, lo retirado y las revisiones de antes. */
export const veTodo = (u: Pick<SessionUser, 'permisos'>): boolean =>
  tiene(u, 'documentos.editar') || tiene(u, 'documentos.aprobar');

/** A quien se le ha pedido el visto bueno ve esa revisión mientras se está mirando, aunque no prepare documentos. */
export const daVisto = (u: Pick<SessionUser, 'id'>, r: string): string =>
  `(${r}.estado = 'en_revision' AND EXISTS (SELECT 1 FROM documento_vistos dv
    WHERE dv.revision_id = ${r}.id AND dv.usuario_id = ${Math.trunc(Number(u.id)) || 0}))`;

/**
 * Condición SQL de los documentos que ve la persona: los de su organización que valen hoy (o todos, si los prepara o
 * los aprueba). Quien solo tiene algunas máquinas no ve los que son de otras.
 */
export function filtroDocumentos(u: Pick<SessionUser, 'id' | 'org' | 'activos' | 'permisos'>, d = 'd'): string {
  const org = `${d}.organizacion_id = ${orgDe(u)}`;
  const partes: string[] = [];
  if (!veTodo(u))
    partes.push(`EXISTS (SELECT 1 FROM documento_revisiones fr WHERE fr.documento_id = ${d}.id AND ${valeHoy('fr')})`);
  if (u.activos) {
    const suyas = u.activos.map((id) => Math.trunc(Number(id)) || 0).join(', ') || '0';
    partes.push(`(${d}.general = 1 OR EXISTS (SELECT 1 FROM documento_ambitos fa WHERE fa.documento_id = ${d}.id
      AND (fa.activo_id IN (${suyas}) OR fa.clase_id IN (SELECT clase_id FROM activos WHERE id IN (${suyas})))))`);
  }
  if (!partes.length) return `(${org})`;
  return `(${org} AND ((${partes.join(' AND ')}) OR EXISTS (SELECT 1 FROM documento_revisiones fv
    WHERE fv.documento_id = ${d}.id AND ${daVisto(u, 'fv')})))`;
}
