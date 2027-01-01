/** Cada versión de la lista de piezas de una máquina (ADR 0184). */

const ACTUAL = `(SELECT json_group_array(json_object('repuesto_id', y.repuesto_id, 'cantidad', y.cantidad,
    'posicion', y.posicion, 'funcion', y.funcion, 'notas', y.notas))
  FROM (SELECT * FROM repuestos_activos WHERE activo_id = j.value ORDER BY repuesto_id) y)`;

interface Cambio {
  /** Desde cuándo vale; null si no se sabe. */
  desde: string | null;
  motivo: string;
  usuario: number | null;
}

/** Guarda la lista que tiene ahora cada máquina, si no es como la última guardada. */
export const guardarVersion = (db: D1Database, activos: readonly number[], x: Cambio): D1PreparedStatement =>
  db
    .prepare(
      `INSERT INTO activo_listas (activo_id, numero, desde, motivo, piezas, usuario_id)
       SELECT z.id, COALESCE(v.numero, 0) + 1, ?2, ?3, z.piezas, ?4
       FROM (SELECT j.value AS id, ${ACTUAL} AS piezas FROM json_each(?1) j) z
         LEFT JOIN activo_listas v ON v.activo_id = z.id
           AND v.numero = (SELECT MAX(numero) FROM activo_listas WHERE activo_id = z.id)
       WHERE z.piezas <> COALESCE(v.piezas, '[]')`,
    )
    .bind(JSON.stringify([...new Set(activos)]), x.desde, x.motivo, x.usuario);

/** Va delante de un cambio: lo que hubiera sin guardar, para que no se pierda. */
export const guardarComoEstaba = (db: D1Database, activos: readonly number[]): D1PreparedStatement =>
  guardarVersion(db, activos, { desde: null, motivo: 'Como estaba', usuario: null });
