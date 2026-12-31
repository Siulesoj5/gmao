import { orgDe, tiene } from '../../../shared/acceso.ts';
import { fail } from '../../../shared/errors.ts';
import type { SessionUser } from '../../../shared/user.ts';
import type { EstadoPapel } from '../domain/papeles.ts';

/** Lo que vale hoy de cada persona: una fila por tipo, con la caducidad más lejana. Sale también lo caducado. */
export const LO_QUE_VALE = `(SELECT usuario_id, tipo, NULLIF(MAX(COALESCE(caduca, '9999-12-31')), '9999-12-31') AS caduca
  FROM usuario_habilitaciones WHERE estado = 'valida' AND (desde IS NULL OR desde <= date('now'))
  GROUP BY usuario_id, tipo)`;

export interface Papel {
  id: number;
  usuario_id: number;
  persona: string;
  tipo: string;
  nombre: string;
  estado: EstadoPapel;
  creado_por: number | null;
}

/** ¿Lleva los papeles de esa persona? Solo su organización principal: son suyos, no de una relación. */
export const llevaPapeles = async (db: D1Database, u: SessionUser, persona: number): Promise<boolean> =>
  tiene(u, 'usuarios.gestionar') &&
  Boolean(
    await db.prepare('SELECT 1 FROM usuarios WHERE id = ? AND organizacion_id = ?').bind(persona, orgDe(u)).first(),
  );

/** Un papel, si es suyo o lleva los de esa persona. Para los demás no existe. */
export async function buscarPapel(db: D1Database, u: SessionUser, id: number): Promise<Papel & { lleva: boolean }> {
  const x = await db
    .prepare(
      `SELECT h.id, h.usuario_id, p.nombre AS persona, h.tipo, t.nombre, h.estado, h.creado_por
       FROM usuario_habilitaciones h JOIN usuarios p ON p.id = h.usuario_id
       JOIN tipos_habilitacion t ON t.codigo = h.tipo WHERE h.id = ?`,
    )
    .bind(id)
    .first<Papel>();
  const lleva = x !== null && (await llevaPapeles(db, u, x.usuario_id));
  if (!x || (!lleva && x.usuario_id !== u.id)) fail(404, 'Ese papel no existe');
  return { ...x, lleva };
}
