import type { SessionUser } from '../../../shared/user.ts';
import { filtroActivos, orgDe } from '../../../shared/acceso.ts';
import { enPalabras, noLlega, type Pide } from '../domain/niveles.ts';

/** La evaluación que vale de `u` en `k`: la última que no puso la propia persona. Si se retiró, no hay nivel. */
export const VIGENTE = (k: string, u: string): string =>
  `(SELECT ev.id FROM competencia_evaluaciones ev WHERE ev.competencia_id = ${k} AND ev.usuario_id = ${u}
     AND ev.metodo <> 'propia' ORDER BY ev.fecha DESC, ev.id DESC LIMIT 1)`;

export interface Nivel {
  id: number;
  usuario_id: number;
  competencia_id: number;
  nivel: number | null;
  fecha: string;
  revisar: string | null;
}

/** El nivel de cada persona en cada competencia de la organización. */
export const niveles = (db: D1Database, org: number, persona: number | null = null) =>
  db
    .prepare(
      `SELECT e.id, e.usuario_id, e.competencia_id, CASE WHEN e.retirada IS NULL THEN e.nivel END AS nivel, e.fecha,
         CASE WHEN e.retirada IS NULL THEN e.revisar END AS revisar
       FROM competencia_evaluaciones e JOIN competencias k ON k.id = e.competencia_id
       WHERE k.organizacion_id = ?1 AND k.activa = 1 AND (?2 IS NULL OR e.usuario_id = ?2)
         AND e.id = ${VIGENTE('e.competencia_id', 'e.usuario_id')}`,
    )
    .bind(org, persona);

export function porPersona(filas: readonly Nivel[]): Map<number, Map<number, number | null>> {
  const m = new Map<number, Map<number, number | null>>();
  for (const f of filas) {
    if (!m.has(f.usuario_id)) m.set(f.usuario_id, new Map());
    m.get(f.usuario_id)!.set(f.competencia_id, f.nivel);
  }
  return m;
}

/** Lo que es obligatorio saber para trabajar en cada máquina y cada persona no tiene. */
export async function faltaSaber(
  db: D1Database,
  activos: readonly number[],
  personas: readonly number[],
): Promise<(activo: number, persona: number) => string[]> {
  const { results: pide } = await db
    .prepare(
      `SELECT a.id AS activo_id, q.competencia_id, k.nombre, q.nivel FROM activos a
       JOIN competencias k ON k.organizacion_id = a.organizacion_id AND k.activa = 1
       JOIN competencia_requisitos q ON q.competencia_id = k.id AND q.obligatorio = 1
         AND (q.activo_id = a.id OR q.clase_id = a.clase_id)
       WHERE a.id IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify(activos))
    .all<Pide & { activo_id: number }>();
  if (!pide.length) return () => [];
  const { results } = await db
    .prepare(
      `SELECT e.usuario_id, e.competencia_id, e.nivel FROM competencia_evaluaciones e
       WHERE e.competencia_id IN (SELECT value FROM json_each(?1)) AND e.usuario_id IN (SELECT value FROM json_each(?2))
         AND e.retirada IS NULL AND e.id = ${VIGENTE('e.competencia_id', 'e.usuario_id')}`,
    )
    .bind(JSON.stringify([...new Set(pide.map((p) => p.competencia_id))]), JSON.stringify(personas))
    .all<Nivel>();
  const tiene = porPersona(results);
  return (activo, persona) =>
    noLlega(
      pide.filter((p) => p.activo_id === activo),
      tiene.get(persona) ?? new Map(),
    ).map(enPalabras);
}

/** Órdenes sin acabar que tiene alguien que ya no llega a lo obligatorio de esa máquina. */
export async function ordenesSinSaber(db: D1Database, u: SessionUser, tiene: ReturnType<typeof porPersona>) {
  const { results } = await db
    .prepare(
      `SELECT o.id, o.titulo, o.asignado_id, p.nombre AS persona, q.competencia_id, k.nombre, q.nivel
       FROM ordenes o JOIN activos a ON a.id = o.activo_id JOIN usuarios p ON p.id = o.asignado_id
       JOIN competencias k ON k.organizacion_id = a.organizacion_id AND k.activa = 1
       JOIN competencia_requisitos q ON q.competencia_id = k.id AND q.obligatorio = 1
         AND (q.activo_id = a.id OR q.clase_id = a.clase_id)
       WHERE o.estado IN ('asignada', 'en_curso', 'en_espera') AND a.organizacion_id = ? AND ${filtroActivos(u)}
       ORDER BY o.id LIMIT 5000`,
    )
    .bind(orgDe(u))
    .all<Pide & { id: number; titulo: string; asignado_id: number; persona: string }>();
  const ordenes = new Map<number, typeof results>();
  for (const x of results) ordenes.set(x.id, [...(ordenes.get(x.id) ?? []), x]);
  return [...ordenes.values()].flatMap((pide) => {
    const [o] = pide;
    const falta = noLlega(pide, tiene.get(o!.asignado_id) ?? new Map()).map(enPalabras);
    return falta.length ? [{ id: o!.id, titulo: o!.titulo, persona: o!.persona, falta }] : [];
  });
}
