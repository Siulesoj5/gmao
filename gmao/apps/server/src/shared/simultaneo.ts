/**
 * Dos personas a la vez (o la misma petición repetida porque se cortó la conexión): entre que se comprueba algo y se
 * guarda, otra petición puede haberlo cambiado. Esta sentencia, la primera de un `batch`, lo vuelve a comprobar dentro
 * de la transacción: si la condición ya no se cumple da un error, D1 deshace el lote entero y la respuesta es un 409
 * (ver `handleError`).
 *
 * SQLite solo deja lanzar errores propios desde un disparador, así que se provoca uno al leer un JSON mal escrito.
 * `condicion` es SQL fijo; los valores van en `valores`.
 */
export const exigir = (
  db: D1Database,
  condicion: string,
  ...valores: (string | number | null)[]
): D1PreparedStatement =>
  db.prepare(`SELECT json(CASE WHEN ${condicion} THEN '1' ELSE 'ha cambiado' END)`).bind(...valores);

/** ¿Es el error de `exigir`? */
export const esCambioSimultaneo = (err: Error): boolean => /malformed JSON/i.test(err.message);
