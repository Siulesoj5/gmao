import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { codigoMaestro, flag, nowStamp, oneOf } from '../../../shared/http.ts';
import { comienzo, type Patron } from '../../documentos/domain/codigos.ts';

/**
 * El código que pone el programa a las máquinas, los repuestos y los proveedores que se dan de alta sin escribirlo. Cada
 * organización dice cómo empieza; lo que ya tiene código no cambia. Se monta en /api/codigos-automaticos.
 */
export const codigosAutomaticos = new Hono<AppEnv>();

const CLASES = ['activo', 'repuesto', 'proveedor'] as const;
export type ClaseCodigo = (typeof CLASES)[number];
/** Dónde están los códigos ya usados. Los que tuvo antes una máquina siguen llevando a ella: también cuentan. */
const USADOS: Record<ClaseCodigo, readonly string[]> = {
  activo: ['activos', 'activo_alias'],
  repuesto: ['repuestos'],
  proveedor: ['proveedores'],
};
const NOMBRES: Record<ClaseCodigo, string> = { activo: 'máquinas', repuesto: 'repuestos', proveedor: 'proveedores' };

interface Regla extends Patron {
  serie: string;
  ultimo: number;
}
const leerRegla = async (db: D1Database, org: number, clase: ClaseCodigo): Promise<Regla | null> => {
  const x = await db
    .prepare(
      'SELECT prefijo, con_anio, cifras, serie, ultimo FROM codigos_automaticos WHERE organizacion_id = ? AND clase = ?',
    )
    .bind(org, clase)
    .first<Omit<Regla, 'con_anio'> & { con_anio: number }>();
  return x && { ...x, con_anio: x.con_anio === 1 };
};

/** El mayor número ya usado con ese comienzo, también si alguien lo escribió a mano. */
const mayor = (clase: ClaseCodigo) =>
  `MAX(${USADOS[clase]
    .map(
      (t) =>
        `COALESCE((SELECT MAX(CAST(substr(codigo, length(?1) + 1) AS INTEGER)) FROM ${t}
           WHERE codigo >= ?1 AND codigo < ?1 || '~' AND length(codigo) BETWEEN length(?1) + 1 AND length(?1) + 9
             AND substr(codigo, length(?1) + 1) NOT GLOB '*[^0-9]*'), 0)`,
    )
    .join(', ')}, 0)`;

const anio = () => nowStamp().slice(0, 4);
const codigo = (p: Patron, base: string, n: number) => `${base}${String(n).padStart(p.cifras, '0')}`;

/** El que tocaría ahora, sin gastarlo, o null si hay que escribirlo. */
async function proximo(db: D1Database, clase: ClaseCodigo, r: Regla | null): Promise<string | null> {
  if (!r) return null;
  const base = comienzo(r, anio());
  const n =
    (await db
      .prepare(`SELECT ${mayor(clase)} AS n`)
      .bind(base)
      .first<number>('n')) ?? 0;
  return codigo(r, base, Math.max(n, r.serie === base ? r.ultimo : 0) + 1);
}

/**
 * Para un alta sin código. `provisional` sirve para comprobar lo demás sin gastar el número; `dar` lo gasta, justo antes
 * de guardar. Con código escrito no hace nada.
 */
export async function codigoDeAlta(
  db: D1Database,
  org: number,
  clase: ClaseCodigo,
  escrito: unknown,
): Promise<{ provisional: unknown; dar: <T extends { codigo: string }>(f: T) => Promise<T> }> {
  if (typeof escrito === 'string' && escrito.trim()) return { provisional: escrito, dar: (f) => Promise.resolve(f) };
  const r = await leerRegla(db, org, clase);
  const provisional = await proximo(db, clase, r);
  if (!r || !provisional) fail(400, 'Falta el código');
  const base = comienzo(r, anio());
  return {
    provisional,
    dar: async (f) => {
      // En una sola sentencia: dos altas a la vez no pueden llevarse el mismo.
      const n = await db
        .prepare(
          `UPDATE codigos_automaticos SET ultimo = MAX(CASE WHEN serie = ?1 THEN ultimo ELSE 0 END, ${mayor(clase)}) + 1,
             serie = ?1 WHERE organizacion_id = ?2 AND clase = ?3 RETURNING ultimo`,
        )
        .bind(base, org, clase)
        .first<number>('ultimo');
      return { ...f, codigo: codigo(r, base, n!) };
    },
  };
}

codigosAutomaticos.get('/', async (c) => {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  return reply<'getCodigosAutomaticos'>(
    c,
    await Promise.all(
      CLASES.map(async (clase) => {
        const r = await leerRegla(db, org, clase);
        const { prefijo, con_anio, cifras } = r ?? { prefijo: '', con_anio: false, cifras: 4 };
        return { clase, activo: r !== null, prefijo, con_anio, cifras, siguiente: await proximo(db, clase, r) };
      }),
    ),
  );
});

codigosAutomaticos.put('/', async (c) => {
  requirePermiso(c, 'maestros.gestionar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'putCodigosAutomaticos'>(c);
  const clase = oneOf(b.clase, CLASES, 'Qué se numera');
  const nota = (detalle: string) =>
    auditar(c, { accion: 'maestros.codigos', modulo: 'maestros', objeto: `codigos:${clase}`, detalle });
  if (!b.activo) {
    await db.batch([
      db.prepare('DELETE FROM codigos_automaticos WHERE organizacion_id = ? AND clase = ?').bind(org, clase),
      nota(`${NOMBRES[clase]}: se escribe a mano`),
    ]);
    return reply<'putCodigosAutomaticos'>(c, { ok: true });
  }
  const prefijo = codigoMaestro(b.prefijo, 10);
  // Con un número pegado a otro, dos series distintas podrían dar lo mismo.
  if (/\d$/.test(prefijo)) fail(400, 'El principio no puede acabar en un número: añádele un guion');
  const cifras = b.cifras ?? 4;
  if (!Number.isInteger(cifras) || cifras < 1 || cifras > 6) fail(400, 'El número lleva entre 1 y 6 cifras');
  const con_anio = flag(b.con_anio, false);
  const p = { prefijo, con_anio: con_anio === 1, cifras };
  await db.batch([
    db
      .prepare(
        `INSERT INTO codigos_automaticos (organizacion_id, clase, prefijo, con_anio, cifras) VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (organizacion_id, clase) DO UPDATE
           SET prefijo = excluded.prefijo, con_anio = excluded.con_anio, cifras = excluded.cifras`,
      )
      .bind(org, clase, prefijo, con_anio, cifras),
    nota(`${NOMBRES[clase]}: desde ahora, como ${codigo(p, comienzo(p, anio()), 1)}`),
  ]);
  return reply<'putCodigosAutomaticos'>(c, { ok: true });
});
