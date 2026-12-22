import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, requirePermiso } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { codigoMaestro, flag, optionalText, param, text } from '../../../shared/http.ts';
import { repetido } from '../../maestros/domain/normalizar.ts';

type Taxonomia = OpResponse<'getTaxonomia'>;
interface Clase {
  id: number;
  codigo: string;
  nombre: string;
  activo: 0 | 1;
}
interface Subunidad extends Clase {
  clase_id: number;
}
interface Elemento extends Clase {
  subunidad_id: number;
  mecanismo_esperado: string | null;
}

/**
 * Maestro de codificación de averías: la taxonomía de fallos (ampliación de la ISO 14224:2016) en árbol
 * clase de equipo → subunidad → elemento mantenible, y las listas de modos, mecanismos, causas y detección.
 * Todos lo leen (son los desplegables del cierre); el administrador lo cambia. Las listas se editan en
 * /api/maestros. Se monta en /api/taxonomia.
 *
 * Los códigos usados por alguna avería no se borran: se dan de baja (activo = 0) y dejan de salir al clasificar.
 */
export const taxonomia = new Hono<AppEnv>();
taxonomia.use('*', conPermiso('taxonomia.ver'));

taxonomia.get('/', async (c) => {
  const db = c.env.DB;
  const lista = async <T>(sql: string): Promise<T[]> => (await db.prepare(sql).all<T>()).results;
  const [clases, subunidades, elementos, modos, mecanismos, causas, deteccion] = await Promise.all([
    lista<Clase>('SELECT id, codigo, nombre, activo FROM tax_clases ORDER BY nombre'),
    lista<Subunidad>('SELECT id, clase_id, codigo, nombre, activo FROM tax_subunidades ORDER BY id'),
    lista<Elemento>(
      'SELECT id, subunidad_id, codigo, nombre, mecanismo_esperado, activo FROM tax_elementos ORDER BY id',
    ),
    lista<Taxonomia['modos'][number]>('SELECT codigo, nombre, activo FROM tax_modos ORDER BY rowid'),
    lista<Taxonomia['mecanismos'][number]>('SELECT codigo, grupo, nombre, activo FROM tax_mecanismos ORDER BY codigo'),
    lista<Taxonomia['causas'][number]>('SELECT codigo, grupo, nombre, activo FROM tax_causas ORDER BY codigo'),
    lista<Taxonomia['deteccion'][number]>('SELECT codigo, nombre, activo FROM tax_deteccion ORDER BY rowid'),
  ]);
  const arbol = clases.map((cl) => ({
    ...cl,
    subunidades: subunidades
      .filter((s) => s.clase_id === cl.id)
      .map((s) => ({
        id: s.id,
        codigo: s.codigo,
        nombre: s.nombre,
        activo: s.activo,
        elementos: elementos
          .filter((e) => e.subunidad_id === s.id)
          .map(({ id, codigo, nombre, mecanismo_esperado, activo }) => ({
            id,
            codigo,
            nombre,
            mecanismo_esperado,
            activo,
          })),
      })),
  }));
  return reply<'getTaxonomia'>(c, { clases: arbol, modos, mecanismos, causas, deteccion });
});

/** Ni el código ni el nombre se repiten entre hermanos (mismo padre). */
async function comprobarHermanos(
  db: D1Database,
  sql: string,
  padre: number | null,
  codigo: string,
  nombre: string,
  id = 0,
): Promise<void> {
  const { results } = await db
    .prepare(sql)
    .bind(...(padre === null ? [] : [padre]))
    .all<{ id: number; codigo: string; nombre: string }>();
  const otros = results.filter((r) => r.id !== id);
  if (otros.some((r) => r.codigo === codigo)) fail(409, `Ya existe el código ${codigo}`);
  const igual = repetido(nombre, otros);
  if (igual) fail(409, `Ya existe «${igual.nombre}» (${igual.codigo})`);
}

async function mecanismoValido(db: D1Database, v: unknown): Promise<string | null> {
  const m = optionalText(v, 10);
  if (!m) return null;
  if (!(await db.prepare('SELECT 1 FROM tax_mecanismos WHERE codigo = ?').bind(m).first())) {
    fail(400, 'Ese mecanismo no existe');
  }
  return m;
}

// ─── Clases de equipo ───
const SQL_CLASES = 'SELECT id, codigo, nombre FROM tax_clases';

taxonomia.post('/clases', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  const b = await readOpBody<'postTaxonomiaClases'>(c);
  const codigo = codigoMaestro(b.codigo, 10);
  const nombre = text(b.nombre, 'el nombre', 120);
  await comprobarHermanos(c.env.DB, SQL_CLASES, null, codigo, nombre);
  const f = await c.env.DB.prepare('INSERT INTO tax_clases (codigo, nombre) VALUES (?, ?) RETURNING id')
    .bind(codigo, nombre)
    .first<{ id: number }>();
  return reply<'postTaxonomiaClases'>(c, { id: f!.id }, 201);
});

taxonomia.put('/clases/:id', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  const id = param(c);
  const b = await readOpBody<'putTaxonomiaClasesById'>(c);
  const codigo = codigoMaestro(b.codigo, 10);
  const nombre = text(b.nombre, 'el nombre', 120);
  await comprobarHermanos(c.env.DB, SQL_CLASES, null, codigo, nombre, id);
  const r = await c.env.DB.prepare('UPDATE tax_clases SET codigo = ?, nombre = ?, activo = ? WHERE id = ?')
    .bind(codigo, nombre, flag(b.activo, true), id)
    .run();
  if (!r.meta.changes) fail(404, 'Esa clase no existe');
  return reply<'putTaxonomiaClasesById'>(c, { ok: true });
});

taxonomia.delete('/clases/:id', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  const id = param(c);
  const uso = await c.env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM activos WHERE clase_id = ?) + (SELECT COUNT(*) FROM tax_subunidades WHERE clase_id = ?)
       + (SELECT COUNT(*) FROM modelos_maquina WHERE clase_id = ?) AS n`,
  )
    .bind(id, id, id)
    .first<{ n: number }>();
  if (uso!.n) fail(409, 'Esa clase tiene máquinas, modelos o subunidades: dala de baja en lugar de borrarla');
  const r = await c.env.DB.prepare('DELETE FROM tax_clases WHERE id = ?').bind(id).run();
  if (!r.meta.changes) fail(404, 'Esa clase no existe');
  return reply<'deleteTaxonomiaClasesById'>(c, { ok: true });
});

// ─── Subunidades ───
const SQL_SUBUNIDADES = 'SELECT id, codigo, nombre FROM tax_subunidades WHERE clase_id = ?';

taxonomia.post('/subunidades', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  const b = await readOpBody<'postTaxonomiaSubunidades'>(c);
  const claseId = Number(b.clase_id);
  if (!(await c.env.DB.prepare('SELECT 1 FROM tax_clases WHERE id = ?').bind(claseId).first())) {
    fail(400, 'Esa clase no existe');
  }
  const codigo = codigoMaestro(b.codigo, 10);
  const nombre = text(b.nombre, 'el nombre', 120);
  await comprobarHermanos(c.env.DB, SQL_SUBUNIDADES, claseId, codigo, nombre);
  const f = await c.env.DB.prepare(
    'INSERT INTO tax_subunidades (clase_id, codigo, nombre) VALUES (?, ?, ?) RETURNING id',
  )
    .bind(claseId, codigo, nombre)
    .first<{ id: number }>();
  return reply<'postTaxonomiaSubunidades'>(c, { id: f!.id }, 201);
});

taxonomia.put('/subunidades/:id', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  const id = param(c);
  const actual =
    (await c.env.DB.prepare('SELECT clase_id FROM tax_subunidades WHERE id = ?')
      .bind(id)
      .first<{ clase_id: number }>()) ?? fail(404, 'Esa subunidad no existe');
  const b = await readOpBody<'putTaxonomiaSubunidadesById'>(c);
  const codigo = codigoMaestro(b.codigo, 10);
  const nombre = text(b.nombre, 'el nombre', 120);
  await comprobarHermanos(c.env.DB, SQL_SUBUNIDADES, actual.clase_id, codigo, nombre, id);
  await c.env.DB.prepare('UPDATE tax_subunidades SET codigo = ?, nombre = ?, activo = ? WHERE id = ?')
    .bind(codigo, nombre, flag(b.activo, true), id)
    .run();
  return reply<'putTaxonomiaSubunidadesById'>(c, { ok: true });
});

taxonomia.delete('/subunidades/:id', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  const id = param(c);
  const uso = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM tax_elementos WHERE subunidad_id = ?')
    .bind(id)
    .first<{ n: number }>();
  if (uso!.n) fail(409, 'Esa subunidad tiene elementos: dala de baja en lugar de borrarla');
  const r = await c.env.DB.prepare('DELETE FROM tax_subunidades WHERE id = ?').bind(id).run();
  if (!r.meta.changes) fail(404, 'Esa subunidad no existe');
  return reply<'deleteTaxonomiaSubunidadesById'>(c, { ok: true });
});

// ─── Elementos mantenibles ───
const SQL_ELEMENTOS = 'SELECT id, codigo, nombre FROM tax_elementos WHERE subunidad_id = ?';

taxonomia.post('/elementos', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  const b = await readOpBody<'postTaxonomiaElementos'>(c);
  const subId = Number(b.subunidad_id);
  if (!(await c.env.DB.prepare('SELECT 1 FROM tax_subunidades WHERE id = ?').bind(subId).first())) {
    fail(400, 'Esa subunidad no existe');
  }
  const codigo = codigoMaestro(b.codigo, 10);
  const nombre = text(b.nombre, 'el nombre', 120);
  await comprobarHermanos(c.env.DB, SQL_ELEMENTOS, subId, codigo, nombre);
  const f = await c.env.DB.prepare(
    'INSERT INTO tax_elementos (subunidad_id, codigo, nombre, mecanismo_esperado) VALUES (?, ?, ?, ?) RETURNING id',
  )
    .bind(subId, codigo, nombre, await mecanismoValido(c.env.DB, b.mecanismo_esperado))
    .first<{ id: number }>();
  return reply<'postTaxonomiaElementos'>(c, { id: f!.id }, 201);
});

taxonomia.put('/elementos/:id', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  const id = param(c);
  const actual =
    (await c.env.DB.prepare('SELECT subunidad_id FROM tax_elementos WHERE id = ?')
      .bind(id)
      .first<{ subunidad_id: number }>()) ?? fail(404, 'Ese elemento no existe');
  const b = await readOpBody<'putTaxonomiaElementosById'>(c);
  const codigo = codigoMaestro(b.codigo, 10);
  const nombre = text(b.nombre, 'el nombre', 120);
  await comprobarHermanos(c.env.DB, SQL_ELEMENTOS, actual.subunidad_id, codigo, nombre, id);
  await c.env.DB.prepare(
    'UPDATE tax_elementos SET codigo = ?, nombre = ?, mecanismo_esperado = ?, activo = ? WHERE id = ?',
  )
    .bind(codigo, nombre, await mecanismoValido(c.env.DB, b.mecanismo_esperado), flag(b.activo, true), id)
    .run();
  return reply<'putTaxonomiaElementosById'>(c, { ok: true });
});

taxonomia.delete('/elementos/:id', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  const id = param(c);
  const uso = await c.env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM ordenes WHERE elemento_id = ?) + (SELECT COUNT(*) FROM puntos_medida WHERE elemento_id = ?)
       + (SELECT COUNT(*) FROM componentes WHERE elemento_id = ?) AS n`,
  )
    .bind(id, id, id)
    .first<{ n: number }>();
  if (uso!.n)
    fail(409, 'Ese elemento ya se usa en averías, puntos de medida o componentes: dalo de baja en lugar de borrarlo');
  const r = await c.env.DB.prepare('DELETE FROM tax_elementos WHERE id = ?').bind(id).run();
  if (!r.meta.changes) fail(404, 'Ese elemento no existe');
  return reply<'deleteTaxonomiaElementosById'>(c, { ok: true });
});
