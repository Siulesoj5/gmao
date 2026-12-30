import type { OpResponse } from '../../../shared/contract.ts';
import { dotacionDe, type Pide } from '../domain/dotacion.ts';

type Ficha = OpResponse<'getEntregasMias'>;
type Entrega = Ficha['entregas'][number];
export type Viva = Omit<Entrega, 'sucesos'> & { persona_id: number; epi: string | null };

/** Lo mismo sin esos campos, que no salen en la respuesta. */
export function sin<T extends object, K extends keyof T>(x: T, ...quitar: K[]): Omit<T, K> {
  const y = { ...x };
  for (const k of quitar) delete y[k];
  return y;
}

const COLUMNAS = `e.id, e.persona_id, e.repuesto_id, e.instrumento_id, r.epi, COALESCE(r.codigo, i.codigo) AS codigo,
  COALESCE(r.descripcion, i.nombre) AS nombre, COALESCE(r.talla, '') AS talla, COALESCE(r.unidad, 'ud') AS unidad,
  l.codigo AS lote, e.modo, e.cantidad, e.quedan, e.fecha, e.vuelve, e.cambiar, e.estado, q.nombre AS entregado_por,
  e.respuesta, e.respuesta_nota, e.respondido, e.comprobado`;
const DESDE = `material_entregas e LEFT JOIN repuestos r ON r.id = e.repuesto_id
  LEFT JOIN instrumentos i ON i.id = e.instrumento_id LEFT JOIN lotes l ON l.id = e.lote_id
  LEFT JOIN usuarios q ON q.id = e.entregado_por`;

/** Lo que tiene alguien ahora mismo: una persona o todas las de la organización. */
export const enManos = async (db: D1Database, org: number, persona: number | null = null): Promise<Viva[]> =>
  (
    await db
      .prepare(
        `SELECT ${COLUMNAS} FROM ${DESDE} WHERE e.organizacion_id = ?1 AND (?2 IS NULL OR e.persona_id = ?2)
           AND e.quedan > 0 ORDER BY e.fecha, e.id LIMIT 5000`,
      )
      .bind(org, persona)
      .all<Viva>()
  ).results;

/** Lo que piden las dotaciones de cada persona. */
export const loQuePiden = async (
  db: D1Database,
  org: number,
  persona: number | null = null,
): Promise<(Pide & { persona_id: number })[]> =>
  (
    await db
      .prepare(
        `SELECT p.persona_id, n.epi, n.repuesto_id, COALESCE(x.nombre, r.descripcion) AS nombre, n.cantidad
         FROM dotaciones d JOIN dotacion_personas p ON p.dotacion_id = d.id
         JOIN dotacion_lineas n ON n.dotacion_id = d.id
         LEFT JOIN epis x ON x.codigo = n.epi LEFT JOIN repuestos r ON r.id = n.repuesto_id
         WHERE d.organizacion_id = ?1 AND (?2 IS NULL OR p.persona_id = ?2) ORDER BY n.id LIMIT 5000`,
      )
      .bind(org, persona)
      .all<Pide & { persona_id: number }>()
  ).results;

/** Lo que tiene una persona, lo que ha tenido y lo que le falta. */
export async function ficha(db: D1Database, org: number, persona: number, hoy: string): Promise<Omit<Ficha, 'nombre'>> {
  const [{ results: todas }, { results: sucesos }, pide] = await Promise.all([
    db
      .prepare(
        `SELECT ${COLUMNAS} FROM ${DESDE} WHERE e.organizacion_id = ? AND e.persona_id = ?
         ORDER BY e.quedan > 0 DESC, e.fecha DESC, e.id DESC LIMIT 500`,
      )
      .bind(org, persona)
      .all<Viva>(),
    db
      .prepare(
        `SELECT s.entrega_id, s.que, s.cantidad, s.nota, u.nombre AS usuario, s.creado
         FROM material_entregas e JOIN material_sucesos s ON s.entrega_id = e.id
         LEFT JOIN usuarios u ON u.id = s.usuario_id
         WHERE e.organizacion_id = ? AND e.persona_id = ? ORDER BY s.id DESC LIMIT 1000`,
      )
      .bind(org, persona)
      .all<Entrega['sucesos'][number] & { entrega_id: number }>(),
    loQuePiden(db, org, persona),
  ]);
  return {
    entregas: todas.map((e) => ({
      ...sin(e, 'persona_id', 'epi'),
      sucesos: sucesos.filter((s) => s.entrega_id === e.id).map((s) => sin(s, 'entrega_id')),
    })),
    dotacion: dotacionDe(pide, todas, hoy),
  };
}
