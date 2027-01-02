import type { Casilla } from '../domain/tabla.ts';

/** Lo escrito en las tablas de los pasos de una orden. */
export const casillasDe = async (db: D1Database, ordenId: number) =>
  (
    await db
      .prepare(
        `SELECT x.tarea_id, x.fila, x.punto, x.columna, x.valor, x.texto, x.mal FROM orden_tareas t
         JOIN orden_tarea_casillas x ON x.tarea_id = t.id WHERE t.orden_id = ? ORDER BY x.id`,
      )
      .bind(ordenId)
      .all<Pick<Casilla, 'fila' | 'punto' | 'columna' | 'valor' | 'texto' | 'mal'> & { tarea_id: number }>()
  ).results;

/** Las casillas juntas por filas, como se enseñan. */
export function enFilas(casillas: Awaited<ReturnType<typeof casillasDe>>, tarea_id: number) {
  const suyas = casillas.filter((x) => x.tarea_id === tarea_id);
  return [...new Set(suyas.map((x) => x.fila))].map((fila) => {
    const de = suyas.filter((x) => x.fila === fila);
    return {
      fila,
      punto: de[0]!.punto,
      casillas: de.map(({ columna, valor, texto, mal }) => ({ columna, valor, texto, mal })),
    };
  });
}

/** Deja en la tabla de un paso solo estas casillas. */
export const sentenciasCasillas = (db: D1Database, tareaId: number, casillas: readonly Casilla[]) => [
  db.prepare('DELETE FROM orden_tarea_casillas WHERE tarea_id = ?').bind(tareaId),
  ...(casillas.length
    ? [
        db
          .prepare(
            `INSERT INTO orden_tarea_casillas (tarea_id, fila, punto, columna, nombre, unidad, minimo, maximo, valor, texto, mal)
             SELECT ?, value->>'fila', value->>'punto', value->>'columna', value->>'nombre', value->>'unidad',
               value->>'minimo', value->>'maximo', value->>'valor', value->>'texto', value->>'mal' FROM json_each(?)`,
          )
          .bind(tareaId, JSON.stringify(casillas)),
      ]
    : []),
];
