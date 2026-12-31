import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { optionalText, param, text } from '../../../shared/http.ts';

/** Perfiles de trabajo y quién hace cada uno. Se monta en /api/competencias/perfiles. */
export const perfiles = new Hono<AppEnv>();
perfiles.use('*', conPermiso('ordenes.planificar'));

/** Ids de personas de la organización, sin repetir. */
export async function leerPersonas(c: Context<AppEnv>, v: unknown): Promise<number[]> {
  const ids = Array.isArray(v) ? [...new Set(v.map(Number))] : [];
  if (ids.length > 500 || ids.some((n) => !Number.isInteger(n) || n <= 0)) fail(400, 'Personas no válidas');
  const { results } = await c.env.DB.prepare(
    `SELECT DISTINCT usuario_id FROM relaciones WHERE organizacion_id = ? AND usuario_id IN (SELECT value FROM json_each(?))`,
  )
    .bind(orgDe(c.get('user')), JSON.stringify(ids))
    .all();
  if (results.length !== ids.length) fail(400, 'Alguna persona no existe');
  return ids;
}

async function leer(c: Context<AppEnv>) {
  const b = await readOpBody<'postCompetenciasPerfiles'>(c);
  return {
    ...{ nombre: text(b.nombre, 'el nombre', 100), clasificacion: optionalText(b.clasificacion, 100) },
    personas: JSON.stringify(await leerPersonas(c, b.personas)),
  };
}
const apuntar = (c: Context<AppEnv>, detalle: string) =>
  auditar(c, { organizacion_id: orgDe(c.get('user')), accion: 'perfil.cambio', objeto: 'perfiles', detalle });

const buscar = async (c: Context<AppEnv>): Promise<{ id: number; nombre: string }> =>
  (await c.env.DB.prepare('SELECT id, nombre FROM perfiles WHERE id = ? AND organizacion_id = ?')
    .bind(param(c), orgDe(c.get('user')))
    .first<{ id: number; nombre: string }>()) ?? fail(404, 'Ese perfil no existe');

perfiles.post('/', async (c) => {
  const f = await leer(c);
  const db = c.env.DB;
  const [r] = await db.batch<{ id: number }>([
    db
      .prepare('INSERT INTO perfiles (organizacion_id, nombre, clasificacion) VALUES (?, ?, ?) RETURNING id')
      .bind(orgDe(c.get('user')), f.nombre, f.clasificacion),
    db
      .prepare(
        `INSERT INTO perfil_personas (perfil_id, usuario_id) SELECT (SELECT MAX(id) FROM perfiles), value FROM json_each(?)`,
      )
      .bind(f.personas),
    apuntar(c, `Alta: ${f.nombre}`),
  ]);
  return reply<'postCompetenciasPerfiles'>(c, { id: r!.results[0]!.id }, 201);
});

perfiles.put('/:id', async (c) => {
  const p = await buscar(c);
  const f = await leer(c);
  const db = c.env.DB;
  await db.batch([
    db.prepare('UPDATE perfiles SET nombre = ?, clasificacion = ? WHERE id = ?').bind(f.nombre, f.clasificacion, p.id),
    db.prepare('DELETE FROM perfil_personas WHERE perfil_id = ?').bind(p.id),
    db
      .prepare('INSERT INTO perfil_personas (perfil_id, usuario_id) SELECT ?, value FROM json_each(?)')
      .bind(p.id, f.personas),
    apuntar(c, f.nombre),
  ]);
  return reply<'putCompetenciasPerfilesById'>(c, { ok: true });
});

perfiles.delete('/:id', async (c) => {
  const p = await buscar(c);
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM perfiles WHERE id = ?').bind(p.id),
    apuntar(c, `Quitado: ${p.nombre}`),
  ]);
  return reply<'deleteCompetenciasPerfilesById'>(c, { ok: true });
});
