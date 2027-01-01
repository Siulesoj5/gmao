import { nowStamp } from '../../../shared/http.ts';

/** La tarifa que valía un día. `?persona` y `?dia` son los parámetros de la consulta que la usa. */
export const tarifaEnSql = (persona: string, dia: string): string =>
  `(SELECT tp.coste_hora FROM tarifas_persona tp WHERE tp.usuario_id = ${persona} AND tp.desde <= ${dia}
    ORDER BY tp.desde DESC, tp.id DESC LIMIT 1)`;

export interface Tarifa {
  desde: string;
  coste_hora: number | null;
  coste_anual?: number | null;
  horas_anuales?: number | null;
}

/** Apunta una tarifa desde un día y deja en la persona la que vale hoy. */
export const sentenciasTarifa = (db: D1Database, persona: number, t: Tarifa, quien: number | null) => [
  db
    .prepare(
      `INSERT INTO tarifas_persona (usuario_id, desde, coste_hora, coste_anual, horas_anuales, creado_por)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(persona, t.desde, t.coste_hora, t.coste_anual ?? null, t.horas_anuales ?? null, quien),
  db
    .prepare(`UPDATE usuarios SET coste_hora = ${tarifaEnSql('usuarios.id', '?1')} WHERE id = ?2`)
    .bind(nowStamp().slice(0, 10), persona),
];

/** Cada noche: las tarifas que empiezan a valer hoy pasan a ser la de la persona. */
export async function estrenarTarifas(db: D1Database, hoy: string): Promise<number> {
  const r = await db
    .prepare(
      `UPDATE usuarios SET coste_hora = ${tarifaEnSql('usuarios.id', '?1')}
       WHERE id IN (SELECT usuario_id FROM tarifas_persona WHERE desde BETWEEN date(?1, '-7 days') AND ?1)
         AND coste_hora IS NOT ${tarifaEnSql('usuarios.id', '?1')}`,
    )
    .bind(hoy)
    .run();
  return r.meta.changes;
}
