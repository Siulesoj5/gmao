import type { OpResponse } from './contract.ts';

/**
 * Lo apuntado (horas, medidas, producción) no se borra ni se cambia sin dejar rastro: se guarda lo que ponía, lo que
 * pone y por qué. Solo se deshace sin más lo que se acaba de apuntar.
 */
export const MINUTOS_PARA_DESHACER = 15;
/** Condición SQL: se acaba de apuntar. */
export const RECIEN = `creado > datetime('now', '-${MINUTOS_PARA_DESHACER} minutes')`;

interface Correccion {
  tipo: 'horas' | 'medida' | 'produccion';
  activo_id: number;
  orden_id?: number;
  punto_id?: number;
  persona_id?: number;
  antes: string;
  despues: string | null;
  motivo: string;
  usuario_id: number;
}

export const anotarCorreccion = (db: D1Database, c: Correccion): D1PreparedStatement =>
  db
    .prepare(
      `INSERT INTO correcciones (tipo, activo_id, orden_id, punto_id, persona_id, antes, despues, motivo, usuario_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      ...[c.tipo, c.activo_id, c.orden_id ?? null, c.punto_id ?? null, c.persona_id ?? null, c.antes, c.despues],
      ...[c.motivo, c.usuario_id],
    );

/** Lo corregido en una orden o en un punto de medida, lo último primero. */
export const correccionesDe = async (db: D1Database, de: 'orden_id' | 'punto_id', id: number) =>
  (
    await db
      .prepare(
        `SELECT x.id, p.nombre AS persona, x.antes, x.despues, x.motivo, u.nombre AS usuario, x.creado
         FROM correcciones x LEFT JOIN usuarios p ON p.id = x.persona_id LEFT JOIN usuarios u ON u.id = x.usuario_id
         WHERE x.${de} = ? ORDER BY x.id DESC LIMIT 200`,
      )
      .bind(id)
      .all<OpResponse<'getOrdenesById'>['correcciones'][number]>()
  ).results;

/** «3,5»: como se escribe en español, para dejarlo por escrito. */
export const enTexto = (n: number): string => String(n).replace('.', ',');
/** «01/02/2027». */
export const diaEnTexto = (f: string): string => f.split('-').reverse().join('/');
