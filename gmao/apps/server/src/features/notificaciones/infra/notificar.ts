import type { Permiso } from '../../usuarios/domain/roles.ts';
import { permisosDe, ROLES } from '../../usuarios/domain/roles.ts';

/**
 * Avisos a las personas, dentro de la aplicación (la campana de la cabecera) y, si la persona lo ha permitido, como
 * notificación del navegador. Se crean a la vez que lo que avisan, en el mismo lote de sentencias.
 *
 * - `para`: ids de personas, o un permiso (todas las personas activas cuyo rol en su relación con la organización
 *   tiene ese permiso).
 * - `clave`: para no repetir un aviso que se comprueba a menudo (un pedido retrasado, un repuesto bajo mínimos).
 *   Con la misma persona y clave, solo se guarda el primero.
 */
export interface Notificacion {
  para: number[] | Permiso;
  tipo: TipoNotificacion;
  texto: string;
  enlace?: string;
  clave?: string;
  /** Quien la provoca no se la manda a sí mismo. */
  salvo?: number;
  /** Con `para` como permiso: solo a las personas de esta organización. */
  organizacion?: number;
}

export const TIPOS_NOTIFICACION = [
  'averia_urgente',
  'asignada',
  'alarma',
  'stock',
  'pedido_tarde',
  'inspeccion',
  'accion',
  'parte_por_validar',
  'documento',
  'conversacion',
  'plazo',
  'compra',
  'contrato',
<<<<<<< HEAD
  'indicador',
=======
  'copia',
>>>>>>> origin/main
] as const;
export type TipoNotificacion = (typeof TIPOS_NOTIFICACION)[number];

/** Si el rol propio (activo) de la relación `r` añade o quita el permiso: se completa con `concedido`. */
const AJUSTE_ROL = `SELECT 1 FROM rol_propio_permisos a JOIN roles_propios p ON p.id = a.rol_id
  WHERE a.rol_id = r.rol_propio_id AND p.activo = 1 AND p.plantilla = r.rol AND a.permiso = ?`;

/** Los roles que tienen un permiso, para la consulta SQL. */
export const rolesCon = (permiso: Permiso): string[] => ROLES.filter((r) => permisosDe(r).includes(permiso));

export function sentenciasNotificar(db: D1Database, n: Notificacion): D1PreparedStatement[] {
  const enlace = n.enlace ?? '';
  const clave = n.clave ?? '';
  const salvo = n.salvo ?? 0;
  if (Array.isArray(n.para)) {
    return n.para
      .filter((id) => id !== salvo)
      .map((id) =>
        db
          .prepare(
            `INSERT OR IGNORE INTO notificaciones (usuario_id, tipo, texto, enlace, clave)
             SELECT id, ?, ?, ?, ? FROM usuarios WHERE id = ? AND activo = 1`,
          )
          .bind(n.tipo, n.texto, enlace, clave, id),
      );
  }
  const roles = rolesCon(n.para);
  return [
    db
      .prepare(
        `INSERT OR IGNORE INTO notificaciones (usuario_id, tipo, texto, enlace, clave)
         SELECT DISTINCT u.id, ?, ?, ?, ? FROM usuarios u JOIN relaciones r ON r.usuario_id = u.id
         WHERE u.activo = 1 AND u.id <> ? AND r.estado = 'activa' AND (r.hasta IS NULL OR r.hasta > datetime('now'))
           AND (? IS NULL OR r.organizacion_id = ?)
           AND ((r.rol IN (${roles.map(() => '?').join(', ')}) AND NOT EXISTS (${AJUSTE_ROL} AND a.concedido = 0))
             OR EXISTS (${AJUSTE_ROL} AND a.concedido = 1))`,
      )
      .bind(
        n.tipo,
        n.texto,
        enlace,
        clave,
        salvo,
        n.organizacion ?? null,
        n.organizacion ?? null,
        ...roles,
        n.para,
        n.para,
      ),
  ];
}

export async function notificar(db: D1Database, ...ns: Notificacion[]): Promise<void> {
  const stmts = ns.flatMap((n) => sentenciasNotificar(db, n));
  if (stmts.length) await db.batch(stmts);
}
