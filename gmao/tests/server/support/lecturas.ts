import type { DatabaseSync } from 'node:sqlite';

/**
 * D1 cobra por fila leída y el cupo gratis (5 millones al día) es de toda la cuenta de Cloudflare: una consulta que
 * recorre una tabla entera por cada fila de otra puede dejar sin servicio al GMAO y a las demás aplicaciones de la
 * cuenta. Con los pocos datos de las pruebas no se nota, así que se mira cómo piensa resolverla SQLite.
 */

/** Tablas que siempre tienen pocas filas (decenas): recorrerlas varias veces no importa. */
export const TABLAS_PEQUENAS = new Set([
  'activo_habilitaciones',
  'activos',
  'almacenes',
  'gama_repuestos',
  'habilitaciones_maquina',
  'organizacion_ajustes',
  'organizaciones',
  'planes',
  'presupuestos',
  'puntos_medida',
  'ronda_puntos',
  'ubicaciones',
  'usuario_activos',
  'usuario_habilitaciones',
  'usuarios',
  'ventanas_parada',
]);

/** Como mucho, las consultas que D1 deja hacer en una petición con el plan gratuito. */
export const MAX_CONSULTAS = 50;

/** Como mucho, los SELECT que D1 deja unir con UNION, INTERSECT o EXCEPT. El SQLite de las pruebas deja 500. */
export const MAX_UNIDOS = 5;

/** Cuántos SELECT une como mucho una misma consulta, contando cada paréntesis por separado. */
export function selectUnidos(sql: string): number {
  const niveles = [1];
  let mas = 1;
  for (const [t] of sql.matchAll(/'(?:[^']|'')*'|--[^\n]*|[()]|\b(?:UNION|INTERSECT|EXCEPT)\b/gi)) {
    if (t === '(') niveles.push(1);
    else if (t === ')') niveles.pop();
    else if (/^[uie]/i.test(t)) mas = Math.max(mas, ++niveles[niveles.length - 1]!);
  }
  return mas;
}

interface Paso {
  id: number;
  parent: number;
  detail: string;
}

/** Las tablas grandes que la consulta recorrería enteras una vez por cada fila de otra. */
export function recorridosRepetidos(db: DatabaseSync, sql: string): string[] {
  if (!/^\s*(SELECT|WITH)\b/i.test(sql)) return [];
  const tablas = new Set(
    (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((t) => t.name),
  );
  const pasos = db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all() as unknown as Paso[];
  const porId = new Map(pasos.map((p) => [p.id, p]));
  // El plan nombra las tablas por su alias. Un alias usado para dos tablas a la vez se mira en todas.
  const alias = new Map<string, Set<string>>();
  for (const [, tabla, nombre] of sql.matchAll(/\b(?:FROM|JOIN)\s+(\w+)(?:\s+(?:AS\s+)?(\w+))?/gi))
    for (const n of [nombre, tabla]) if (n) alias.set(n, (alias.get(n) ?? new Set()).add(tabla!));
  const malas = new Set<string>();
  for (const p of pasos) {
    const nombre = /^SCAN (\w+)/.exec(p.detail)?.[1];
    if (!nombre) continue;
    let repetido = pasos.some((x) => x.parent === p.parent && x.id < p.id && /^(SCAN|SEARCH) /.test(x.detail));
    for (let q = porId.get(p.parent); q && !repetido; q = porId.get(q.parent)) repetido = /CORRELATED/.test(q.detail);
    if (!repetido) continue;
    for (const t of alias.get(nombre) ?? [nombre]) if (tablas.has(t) && !TABLAS_PEQUENAS.has(t)) malas.add(t);
  }
  return [...malas];
}
