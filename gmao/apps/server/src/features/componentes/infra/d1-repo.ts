import { filtroActivos } from '../../../shared/acceso.ts';
import type { OpResponse } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { horasDePieza } from '../domain/vida.ts';

export type Componente = OpResponse<'getComponentes'>[number];
type Fila = Omit<Componente, 'horas'> & { horas_uso: number };

const CONSULTA = `SELECT x.id, x.activo_id, a.horas_uso, x.elemento_id, su.nombre || ' › ' || e.nombre AS elemento,
    x.repuesto_id, r.codigo AS repuesto_codigo, x.nombre, x.numero_serie, x.montado, x.horas_montaje, x.horas_previas,
    x.orden_montaje_id, x.desmontado, x.horas_desmontaje, x.motivo, x.orden_desmontaje_id, x.notas
  FROM componentes x JOIN activos a ON a.id = x.activo_id LEFT JOIN tax_elementos e ON e.id = x.elemento_id
  LEFT JOIN tax_subunidades su ON su.id = e.subunidad_id LEFT JOIN repuestos r ON r.id = x.repuesto_id`;

const salida = ({ horas_uso, ...f }: Fila): Componente => ({ ...f, horas: horasDePieza(f, horas_uso) });

/** Los de una máquina: primero los que lleva puestos y después los que se quitaron, del más nuevo al más viejo. */
export async function componentesDe(db: D1Database, activoId: number): Promise<Componente[]> {
  const { results } = await db
    .prepare(`${CONSULTA} WHERE x.activo_id = ? ORDER BY x.desmontado IS NOT NULL, x.desmontado DESC, x.nombre, x.id`)
    .bind(activoId)
    .all<Fila>();
  return results.map(salida);
}

/** Un componente de una máquina que la persona puede ver; si no, como si no existiera. */
export async function buscarComponente(db: D1Database, id: number, u: SessionUser): Promise<Fila> {
  return (
    (await db
      .prepare(`${CONSULTA} WHERE x.id = ? AND ${filtroActivos(u)}`)
      .bind(id)
      .first<Fila>()) ?? fail(404, 'Ese componente no existe')
  );
}

/** Lo que marcaba el contador de la máquina al acabar un día: lo de ahora menos lo apuntado después. */
export async function horasEnFecha(db: D1Database, activoId: number, fecha: string): Promise<number> {
  const f = await db
    .prepare(
      `SELECT a.horas_uso - COALESCE((SELECT SUM(u.horas) FROM usos u WHERE u.activo_id = a.id AND u.fecha > ?), 0) AS h
       FROM activos a WHERE a.id = ?`,
    )
    .bind(fecha, activoId)
    .first<{ h: number }>();
  return Math.max(0, Math.round((f?.h ?? 0) * 100) / 100);
}

/**
 * Las sentencias que cambian una pieza por otra igual al cerrar una orden: se quita la que había (por fallo si es una
 * avería) y, si se dice, se monta la nueva con el mismo repuesto y las mismas horas del contador.
 */
export function sentenciasSustituir(
  db: D1Database,
  c: { id: number; ordenId: number; usuarioId: number; fecha: string; motivo: 'fallo' | 'preventivo'; nueva: boolean },
): D1PreparedStatement[] {
  return [
    ...(c.nueva
      ? [
          db
            .prepare(
              `INSERT INTO componentes (activo_id, elemento_id, repuesto_id, nombre, montado, horas_montaje,
                 orden_montaje_id, creado_por)
               SELECT x.activo_id, x.elemento_id, x.repuesto_id, x.nombre, ?, a.horas_uso, ?, ?
               FROM componentes x JOIN activos a ON a.id = x.activo_id WHERE x.id = ? AND x.desmontado IS NULL`,
            )
            .bind(c.fecha, c.ordenId, c.usuarioId, c.id),
        ]
      : []),
    db
      .prepare(
        `UPDATE componentes SET desmontado = ?, motivo = ?, orden_desmontaje_id = ?,
           horas_desmontaje = (SELECT a.horas_uso FROM activos a WHERE a.id = componentes.activo_id)
         WHERE id = ? AND desmontado IS NULL`,
      )
      .bind(c.fecha, c.motivo, c.ordenId, c.id),
  ];
}
