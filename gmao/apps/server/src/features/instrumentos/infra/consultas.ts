import { fail } from '../../../shared/errors.ts';
import { type Actuacion, type Aparato, aptitud, enDuda } from '../domain/aptitud.ts';

export type ActuacionDe = Actuacion & { instrumento_id: number };

/** Las actuaciones que cuentan (sin las anuladas), de un aparato o de todos los de la organización. */
export const actuacionesVivas = async (db: D1Database, org: number, id: number | null = null): Promise<ActuacionDe[]> =>
  (
    await db
      .prepare(
        `SELECT x.id, x.instrumento_id, x.tipo, x.fecha, x.error_maximo, x.regla, x.resultado_antes, x.resultado, x.vence
         FROM instrumentos i JOIN instrumento_actuaciones x ON x.instrumento_id = i.id
         WHERE i.organizacion_id = ?1 AND (?2 IS NULL OR i.id = ?2) AND x.anulada IS NULL`,
      )
      .bind(org, id)
      .all<ActuacionDe>()
  ).results;

/** Los aparatos en uso cuya calibración vence antes de `limite`, o ya ha vencido. */
export async function calibracionesQueVencen(db: D1Database, limite: string, org: number | null = null) {
  const { results } = await db
    .prepare(
      `SELECT i.id, i.codigo, i.nombre, i.organizacion_id, i.custodio_id, x.vence FROM instrumentos i
       JOIN instrumento_actuaciones x ON x.id = (SELECT y.id FROM instrumento_actuaciones y
         WHERE y.instrumento_id = i.id AND y.anulada IS NULL AND y.tipo = 'calibracion'
         ORDER BY y.fecha DESC, y.id DESC LIMIT 1)
       WHERE i.estado = 'en_uso' AND x.vence <= ?1 AND (?2 IS NULL OR i.organizacion_id = ?2)`,
    )
    .bind(limite, org)
    .all<{
      id: number;
      codigo: string;
      nombre: string;
      organizacion_id: number;
      custodio_id: number | null;
      vence: string;
    }>();
  return results;
}

/** Falla si con ese aparato no se podía medir ese día esa magnitud. */
export async function comprobarParaMedir(
  db: D1Database,
  id: number | null,
  org: number,
  magnitud: string,
  dia: string,
): Promise<void> {
  if (id === null) return;
  const x =
    (await db
      .prepare(
        `SELECT codigo, magnitud, estado, restriccion, error_maximo, regla FROM instrumentos
         WHERE id = ? AND organizacion_id = ?`,
      )
      .bind(id, org)
      .first<Aparato & { codigo: string; magnitud: string }>()) ?? fail(400, 'Ese aparato no existe');
  if (x.magnitud !== magnitud) fail(400, `${x.codigo} no mide eso`);
  const actos = await actuacionesVivas(db, org, id);
  const { aptitud: a, motivo } = aptitud(x, actos, dia);
  if (a !== 'apto' && a !== 'restringido') fail(400, `Con ${x.codigo} no se puede medir: ${motivo.toLowerCase()}`);
  const mala = enDuda(actos, dia);
  if (mala) fail(400, `${x.codigo} se revisó el ${mala.fecha} y medía mal: esa medida no se puede dar por buena`);
}
