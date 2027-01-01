import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requireCatalogoComun, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { oneOf, optionalId, optionalNumber, optionalText, param } from '../../../shared/http.ts';
import { type Encaje, type Peligro, pegaDe, PELIGROS } from '../domain/sitio.ts';

/** Dónde se puede guardar cada cosa (ADR 0194). Se monta en /api/almacen. */
export const sitio = new Hono<AppEnv>();

type Pega = OpResponse<'getAlmacenSitio'>[number];
export interface Entra {
  repuesto_id: number;
  cantidad: number;
}

type Fila = Omit<Pega, 'pega' | 'impide'> &
  Omit<Encaje, 'peligros' | 'admite' | 'habria'> & { peligros: string; admite: string; cantidad: number };
const COLUMNAS = `r.id AS repuesto_id, r.codigo, r.descripcion AS repuesto, al.id AS almacen_id, al.nombre AS almacen,
  g.temp_min, g.temp_max, COALESCE(g.peligros, '[]') AS peligros, al.temp_min AS al_min, al.temp_max AS al_max,
  al.peligros AS admite, COALESCE(e.cantidad, 0) AS cantidad, e.cabe`;

const mirar = (f: Fila, entra = 0) =>
  pegaDe({
    ...f,
    peligros: JSON.parse(f.peligros) as Peligro[],
    admite: JSON.parse(f.admite) as Peligro[],
    habria: f.cantidad + entra,
  });
const conPega = (filas: readonly Fila[], entra: (f: Fila) => number): Pega[] =>
  filas.flatMap((f) => {
    const p = mirar(f, entra(f));
    const { repuesto_id, codigo, repuesto, almacen_id, almacen } = f;
    return p ? [{ repuesto_id, codigo, repuesto, almacen_id, almacen, ...p }] : [];
  });

/** Lo que no va bien en ese almacén de lo que va a entrar. */
async function pegasAlEntrar(db: D1Database, org: number, almacen: number, entran: readonly Entra[]): Promise<Pega[]> {
  const suma = new Map<number, number>();
  for (const x of entran) suma.set(x.repuesto_id, (suma.get(x.repuesto_id) ?? 0) + x.cantidad);
  const { results } = await db
    .prepare(
      `SELECT ${COLUMNAS} FROM json_each(?1) j JOIN repuestos r ON r.id = j.value
         JOIN almacenes al ON al.id = ?2 AND al.organizacion_id = ?3
         LEFT JOIN repuesto_guardado g ON g.repuesto_id = r.id
         LEFT JOIN existencias e ON e.repuesto_id = r.id AND e.almacen_id = al.id`,
    )
    .bind(JSON.stringify([...suma.keys()]), almacen, org)
    .all<Fila>();
  return conPega(results, (f) => suma.get(f.repuesto_id) ?? 0);
}

/**
 * Antes de que algo entre en un almacén. Si no es su sitio hay que decir por qué se deja ahí, y queda en el movimiento.
 * Devuelve lo que se añade al comentario.
 */
export async function comprobarSitio(
  db: D1Database,
  org: number,
  almacen: number,
  entran: readonly Entra[],
  motivo: unknown,
): Promise<(repuesto: number) => string> {
  const pegas = await pegasAlEntrar(db, org, almacen, entran);
  const no = pegas.find((p) => p.impide);
  if (no) fail(409, `${no.codigo}: ${no.pega}. Elige otro almacén`);
  const dicho = optionalText(motivo, 200);
  if (pegas.length && !dicho)
    fail(409, `${pegas[0]!.codigo}: ${pegas[0]!.pega}. Elige otro almacén o di por qué se guarda ahí`);
  return (repuesto) => (pegas.some((p) => p.repuesto_id === repuesto) ? `Se guarda ahí porque: ${dicho}` : '');
}

/** Junta el comentario y el motivo sin dejar puntos sueltos. */
export const conMotivo = (comentario: string, motivo: string) => [comentario, motivo].filter(Boolean).join('. ');

sitio.get('/sitio', async (c) => {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const lineas = c.req.query('lineas');
  if (lineas) {
    const almacen = optionalId(c.req.query('almacen_id'), 'Almacén') ?? fail(400, 'Elige el almacén');
    const entran = lineas.split(',').map((l) => {
      const [id, n] = l.split('x').map(Number);
      if (!Number.isInteger(id) || !(n! >= 0)) fail(400, 'No se entiende lo que va a entrar');
      return { repuesto_id: id!, cantidad: n! };
    });
    if (entran.length > 300) fail(400, 'Son demasiadas líneas');
    return reply<'getAlmacenSitio'>(c, await pegasAlEntrar(db, org, almacen, entran));
  }
  const { results } = await db
    .prepare(
      `SELECT ${COLUMNAS} FROM almacenes al JOIN existencias e ON e.almacen_id = al.id AND e.cantidad > 0
         JOIN repuestos r ON r.id = e.repuesto_id LEFT JOIN repuesto_guardado g ON g.repuesto_id = r.id
       WHERE al.organizacion_id = ? AND (g.repuesto_id IS NOT NULL OR e.cabe IS NOT NULL) ORDER BY al.nombre, r.codigo`,
    )
    .bind(org)
    .all<Fila>();
  return reply<'getAlmacenSitio'>(
    c,
    conPega(results, () => 0),
  );
});

type Guardado = OpResponse<'getAlmacenRepuestosByIdGuardado'>;

async function leer(db: D1Database, id: number, org: number): Promise<Guardado> {
  const [g, { results }] = await Promise.all([
    db
      .prepare(
        `SELECT g.temp_min, g.temp_max, COALESCE(g.peligros, '[]') AS peligros, COALESCE(g.nota, '') AS nota
         FROM repuestos r LEFT JOIN repuesto_guardado g ON g.repuesto_id = r.id WHERE r.id = ?`,
      )
      .bind(id)
      .first<Omit<Guardado, 'peligros' | 'sitios'> & { peligros: string }>(),
    db
      .prepare(
        `SELECT ${COLUMNAS} FROM almacenes al JOIN repuestos r ON r.id = ?1
           LEFT JOIN repuesto_guardado g ON g.repuesto_id = r.id
           LEFT JOIN existencias e ON e.repuesto_id = r.id AND e.almacen_id = al.id
         WHERE al.organizacion_id = ?2 AND (al.activo = 1 OR e.cantidad <> 0) ORDER BY al.nombre`,
      )
      .bind(id, org)
      .all<Fila>(),
  ]);
  if (!g) fail(404, 'Ese repuesto no existe');
  return {
    ...g,
    peligros: JSON.parse(g.peligros) as Peligro[],
    sitios: results.map((f) => ({
      ...{ almacen_id: f.almacen_id, almacen: f.almacen, cantidad: f.cantidad, cabe: f.cabe },
      pega: f.cantidad > 0 ? (mirar(f)?.pega ?? null) : null,
    })),
  };
}

sitio.get('/repuestos/:id/guardado', async (c) =>
  reply<'getAlmacenRepuestosByIdGuardado'>(c, await leer(c.env.DB, param(c), orgDe(c.get('user')))),
);

/** Las temperaturas y los peligros de una cosa o de un almacén, en orden y sin repetir. */
export function leerCondiciones(b: { temp_min?: unknown; temp_max?: unknown; peligros?: unknown }) {
  const temp_min = optionalNumber(b.temp_min, 'Temperatura mínima', -100, 200);
  const temp_max = optionalNumber(b.temp_max, 'Temperatura máxima', -100, 200);
  if (temp_min !== null && temp_max !== null && temp_min > temp_max)
    fail(400, 'La temperatura mínima no puede ser mayor que la máxima');
  const dichos = Array.isArray(b.peligros) ? b.peligros.map((p) => oneOf(p, PELIGROS, 'Peligro')) : [];
  return { temp_min, temp_max, peligros: JSON.stringify(PELIGROS.filter((p) => dichos.includes(p))) };
}

sitio.put('/repuestos/:id/guardado', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const id = param(c);
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'putAlmacenRepuestosByIdGuardado'>(c);
  const antes = await leer(db, id, org);
  const f = { ...leerCondiciones({ ...antes, ...b }), nota: optionalText(b.nota ?? antes.nota, 500) };
  const cambia =
    f.temp_min !== antes.temp_min ||
    f.temp_max !== antes.temp_max ||
    f.peligros !== JSON.stringify(antes.peligros) ||
    f.nota !== antes.nota;
  // Cómo se guarda es de la cosa, igual para todos; cuánto cabe, de cada almacén.
  if (cambia) requireCatalogoComun(c);
  const sitios = (b.sitios ?? []).map((x) => {
    if (!antes.sitios.some((y) => y.almacen_id === x.almacen_id)) fail(400, 'Ese almacén no existe');
    return { almacen_id: x.almacen_id, cabe: optionalNumber(x.cabe, 'Cuánto cabe', 0.001, 1_000_000) };
  });
  const tocados = sitios.filter((x) => antes.sitios.find((y) => y.almacen_id === x.almacen_id)!.cabe !== x.cabe);
  await db.batch([
    ...(cambia
      ? [
          db
            .prepare(
              `INSERT INTO repuesto_guardado (repuesto_id, temp_min, temp_max, peligros, nota) VALUES (?, ?, ?, ?, ?)
               ON CONFLICT (repuesto_id) DO UPDATE SET temp_min = excluded.temp_min, temp_max = excluded.temp_max,
                 peligros = excluded.peligros, nota = excluded.nota`,
            )
            .bind(id, f.temp_min, f.temp_max, f.peligros, f.nota),
        ]
      : []),
    db
      .prepare(
        `INSERT INTO existencias (repuesto_id, almacen_id, cabe)
         SELECT ?1, value ->> 'almacen_id', value ->> 'cabe' FROM json_each(?2) WHERE true
         ON CONFLICT (repuesto_id, almacen_id) DO UPDATE SET cabe = excluded.cabe`,
      )
      .bind(id, JSON.stringify(tocados)),
    ...(cambia || tocados.length
      ? [auditar(c, { accion: 'almacen.guardado', modulo: 'almacen', objeto: `repuesto:${id}` })]
      : []),
  ]);
  return reply<'putAlmacenRepuestosByIdGuardado'>(c, { ok: true });
});
