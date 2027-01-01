import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { codigoMaestro, flag, optionalId, optionalInteger, optionalText, param, text } from '../../../shared/http.ts';
import { repetido } from '../../maestros/domain/normalizar.ts';
import {
  CLASES_DE_SITIO,
  type ClaseDeSitio,
  comprobarClase,
  comprobarPadre,
  type NodoUbicacion,
  rutas,
} from '../domain/arbol.ts';

type Ubicacion = OpResponse<'getUbicaciones'>[number];

/**
 * Ubicaciones de las máquinas y de los almacenes (tabla maestra en árbol). Cada organización tiene las suyas.
 * Se monta en /api/ubicaciones.
 */
export const ubicaciones = new Hono<AppEnv>();
ubicaciones.use('*', conPermiso('activos.ver'));

async function todas(db: D1Database, org: number): Promise<Ubicacion[]> {
  const { results } = await db
    .prepare(
      `SELECT u.id, u.nombre, u.padre_id, u.descripcion, u.activo, u.tipo,
         (SELECT COUNT(*) FROM activos a WHERE a.ubicacion_id = u.id) AS activos
       FROM ubicaciones u WHERE u.organizacion_id = ?`,
    )
    .bind(org)
    .all<Omit<Ubicacion, 'ruta'>>();
  const r = rutas(results);
  return results
    .map((u) => ({ ...u, ruta: r.get(u.id) ?? u.nombre }))
    .sort((a, b) => a.ruta.localeCompare(b.ruta, 'es'));
}

/** Dos ubicaciones que cuelgan del mismo sitio no pueden llamarse igual (sin mirar tildes ni mayúsculas). */
function comprobarNombre(filas: readonly NodoUbicacion[], nombre: string, padreId: number | null, id = 0): void {
  const hermanas = filas.filter((f) => f.padre_id === padreId && f.id !== id);
  const igual = repetido(nombre, hermanas);
  if (igual) fail(409, `Ya existe la ubicación «${igual.nombre}» en ese sitio`);
}

/** Las clases de sitio que valen en una organización: las del programa y las suyas. */
async function clasesDe(db: D1Database, org: number): Promise<(ClaseDeSitio & { id: number | null; activo: 0 | 1 })[]> {
  const { results } = await db
    .prepare('SELECT id, codigo, nombre, nivel, activo FROM ubicacion_tipos WHERE organizacion_id = ?')
    .bind(org)
    .all<ClaseDeSitio & { id: number; activo: 0 | 1 }>();
  return [...CLASES_DE_SITIO.map((k) => ({ ...k, id: null, activo: 1 as const })), ...results].sort(
    (a, b) => a.nivel - b.nivel || a.nombre.localeCompare(b.nombre, 'es'),
  );
}

/** Lo que se ha dicho que es. Sin decirlo, se queda `antes`. Una de baja solo vale si ya la tenía. */
function leerTipo(v: unknown, clases: Awaited<ReturnType<typeof clasesDe>>, antes = ''): string {
  if (v === undefined) return antes;
  const tipo = optionalText(v, 20);
  if (tipo && tipo !== antes && !clases.some((k) => k.codigo === tipo && k.activo))
    fail(400, 'Esa clase de sitio no existe');
  return tipo;
}

const campos = (b: Record<string, unknown>) => ({
  nombre: text(b.nombre, 'el nombre', 80),
  padre_id: optionalId(b.padre_id, 'Ubicación de arriba'),
  descripcion: optionalText(b.descripcion, 300),
});

ubicaciones.get('/', async (c) => reply<'getUbicaciones'>(c, await todas(c.env.DB, orgDe(c.get('user')))));

ubicaciones.get('/clases', async (c) =>
  reply<'getUbicacionesClases'>(c, await clasesDe(c.env.DB, orgDe(c.get('user')))),
);

ubicaciones.post('/clases', async (c) => {
  requirePermiso(c, 'maestros.gestionar');
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'postUbicacionesClases'>(c);
  const codigo = codigoMaestro(b.codigo);
  const nombre = text(b.nombre, 'el nombre', 60);
  const nivel = optionalInteger(b.nivel, 'Nivel', 1, 99) ?? fail(400, 'Falta el nivel');
  const clases = await clasesDe(c.env.DB, org);
  const igual = repetido(
    nombre,
    clases.map((k, id) => ({ id, nombre: k.nombre })),
  );
  if (igual) fail(409, `Ya existe «${igual.nombre}»`);
  if (clases.some((k) => k.codigo === codigo)) fail(409, 'Ese código ya se usa');
  const r = await c.env.DB.prepare(
    'INSERT INTO ubicacion_tipos (organizacion_id, codigo, nombre, nivel, creado_por) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(org, codigo, nombre, nivel, c.get('user').id)
    .run();
  return reply<'postUbicacionesClases'>(c, { id: r.meta.last_row_id }, 201);
});

/** Dejar de usarla o volver a usarla. Los sitios que ya la tienen la conservan. */
ubicaciones.put('/clases/:id', async (c) => {
  requirePermiso(c, 'maestros.gestionar');
  const b = await readOpBody<'putUbicacionesClasesById'>(c);
  const r = await c.env.DB.prepare('UPDATE ubicacion_tipos SET activo = ? WHERE id = ? AND organizacion_id = ?')
    .bind(flag(b.activo, true), param(c), orgDe(c.get('user')))
    .run();
  if (!r.meta.changes) fail(404, 'Esa clase de sitio no existe');
  return reply<'putUbicacionesClasesById'>(c, { ok: true });
});

ubicaciones.post('/', async (c) => {
  requirePermiso(c, 'maestros.gestionar');
  const b = await readOpBody<'postUbicaciones'>(c);
  const f = campos(b);
  const filas = await todas(c.env.DB, orgDe(c.get('user')));
  const clases = await clasesDe(c.env.DB, orgDe(c.get('user')));
  const tipo = leerTipo(b.tipo, clases);
  comprobarPadre(filas, 0, f.padre_id);
  comprobarNombre(filas, f.nombre, f.padre_id);
  comprobarClase(filas, clases, { id: 0, padre_id: f.padre_id, tipo });
  const fila = await c.env.DB.prepare(
    'INSERT INTO ubicaciones (nombre, padre_id, descripcion, tipo, organizacion_id) VALUES (?, ?, ?, ?, ?) RETURNING id',
  )
    .bind(f.nombre, f.padre_id, f.descripcion, tipo, orgDe(c.get('user')))
    .first<{ id: number }>();
  return reply<'postUbicaciones'>(c, { id: fila!.id }, 201);
});

ubicaciones.put('/:id', async (c) => {
  requirePermiso(c, 'maestros.gestionar');
  const id = param(c);
  const b = await readOpBody<'putUbicacionesById'>(c);
  const f = campos(b);
  const filas = await todas(c.env.DB, orgDe(c.get('user')));
  const u = filas.find((x) => x.id === id) ?? fail(404, 'Esa ubicación no existe');
  const clases = await clasesDe(c.env.DB, orgDe(c.get('user')));
  const tipo = leerTipo(b.tipo, clases, u.tipo);
  comprobarPadre(filas, id, f.padre_id);
  comprobarNombre(filas, f.nombre, f.padre_id, id);
  if (tipo !== u.tipo || f.padre_id !== u.padre_id) comprobarClase(filas, clases, { id, padre_id: f.padre_id, tipo });
  await c.env.DB.prepare(
    'UPDATE ubicaciones SET nombre = ?, padre_id = ?, descripcion = ?, tipo = ?, activo = ? WHERE id = ?',
  )
    .bind(f.nombre, f.padre_id, f.descripcion, tipo, flag(b.activo, true), id)
    .run();
  return reply<'putUbicacionesById'>(c, { ok: true });
});

/** Solo se borra si no la usa nadie; si no, se da de baja (activo = 0). */
ubicaciones.delete('/:id', async (c) => {
  requirePermiso(c, 'maestros.gestionar');
  const id = param(c);
  if (!(await todas(c.env.DB, orgDe(c.get('user')))).some((u) => u.id === id)) fail(404, 'Esa ubicación no existe');
  const uso = await c.env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM activos WHERE ubicacion_id = ?) + (SELECT COUNT(*) FROM ubicaciones WHERE padre_id = ?)
       + (SELECT COUNT(*) FROM almacenes WHERE ubicacion_id = ?) AS n`,
  )
    .bind(id, id, id)
    .first<{ n: number }>();
  if (uso!.n > 0) fail(409, 'Esa ubicación tiene máquinas, almacenes u otras ubicaciones dentro: dala de baja');
  const r = await c.env.DB.prepare('DELETE FROM ubicaciones WHERE id = ?').bind(id).run();
  if (!r.meta.changes) fail(404, 'Esa ubicación no existe');
  return reply<'deleteUbicacionesById'>(c, { ok: true });
});
