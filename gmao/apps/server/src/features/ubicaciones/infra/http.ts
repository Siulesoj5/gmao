import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { flag, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { repetido } from '../../maestros/domain/normalizar.ts';
import { comprobarPadre, type NodoUbicacion, rutas } from '../domain/arbol.ts';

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
      `SELECT u.id, u.nombre, u.padre_id, u.descripcion, u.activo,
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

const campos = (b: Record<string, unknown>) => ({
  nombre: text(b.nombre, 'el nombre', 80),
  padre_id: optionalId(b.padre_id, 'Ubicación de arriba'),
  descripcion: optionalText(b.descripcion, 300),
});

ubicaciones.get('/', async (c) => reply<'getUbicaciones'>(c, await todas(c.env.DB, orgDe(c.get('user')))));

ubicaciones.post('/', async (c) => {
  requirePermiso(c, 'maestros.gestionar');
  const f = campos(await readOpBody<'postUbicaciones'>(c));
  const filas = await todas(c.env.DB, orgDe(c.get('user')));
  comprobarPadre(filas, 0, f.padre_id);
  comprobarNombre(filas, f.nombre, f.padre_id);
  const fila = await c.env.DB.prepare(
    'INSERT INTO ubicaciones (nombre, padre_id, descripcion, organizacion_id) VALUES (?, ?, ?, ?) RETURNING id',
  )
    .bind(f.nombre, f.padre_id, f.descripcion, orgDe(c.get('user')))
    .first<{ id: number }>();
  return reply<'postUbicaciones'>(c, { id: fila!.id }, 201);
});

ubicaciones.put('/:id', async (c) => {
  requirePermiso(c, 'maestros.gestionar');
  const id = param(c);
  const b = await readOpBody<'putUbicacionesById'>(c);
  const f = campos(b);
  const filas = await todas(c.env.DB, orgDe(c.get('user')));
  if (!filas.some((u) => u.id === id)) fail(404, 'Esa ubicación no existe');
  comprobarPadre(filas, id, f.padre_id);
  comprobarNombre(filas, f.nombre, f.padre_id, id);
  await c.env.DB.prepare('UPDATE ubicaciones SET nombre = ?, padre_id = ?, descripcion = ?, activo = ? WHERE id = ?')
    .bind(f.nombre, f.padre_id, f.descripcion, flag(b.activo, true), id)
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
