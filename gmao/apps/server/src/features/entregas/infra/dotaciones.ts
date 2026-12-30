import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { optionalId, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { sin } from './consultas.ts';

/** Lo que tiene que tener quien hace un trabajo, y quién lo hace. */
export const dotaciones = new Hono<AppEnv>();
dotaciones.use('*', conPermiso('almacen.gestionar'));

type Dotacion = OpResponse<'getEntregasDotaciones'>[number];

dotaciones.get('/', async (c) => {
  const org = orgDe(c.get('user'));
  const [ds, lineas, personas] = await c.env.DB.batch<Record<string, unknown>>([
    c.env.DB.prepare('SELECT id, nombre, motivo FROM dotaciones WHERE organizacion_id = ? ORDER BY nombre').bind(org),
    c.env.DB.prepare(
      `SELECT n.dotacion_id, n.epi, n.repuesto_id, COALESCE(x.nombre, r.descripcion) AS nombre, n.cantidad
       FROM dotaciones d JOIN dotacion_lineas n ON n.dotacion_id = d.id LEFT JOIN epis x ON x.codigo = n.epi
       LEFT JOIN repuestos r ON r.id = n.repuesto_id WHERE d.organizacion_id = ? ORDER BY n.id`,
    ).bind(org),
    c.env.DB.prepare(
      `SELECT p.dotacion_id, p.persona_id FROM dotaciones d JOIN dotacion_personas p ON p.dotacion_id = d.id
       WHERE d.organizacion_id = ? ORDER BY p.persona_id`,
    ).bind(org),
  ]);
  return reply<'getEntregasDotaciones'>(
    c,
    (ds!.results as unknown as Pick<Dotacion, 'id' | 'nombre' | 'motivo'>[]).map((d) => ({
      ...d,
      lineas: (lineas!.results as unknown as (Dotacion['lineas'][number] & { dotacion_id: number })[])
        .filter((n) => n.dotacion_id === d.id)
        .map((n) => sin(n, 'dotacion_id')),
      personas: (personas!.results as { dotacion_id: number; persona_id: number }[])
        .filter((p) => p.dotacion_id === d.id)
        .map((p) => p.persona_id),
    })),
  );
});

/** Los datos que llegan, comprobados, y las sentencias que los guardan en la dotación `quien` (SQL fijo). */
async function campos(c: Context<AppEnv>, b: Record<string, unknown>, quien: string) {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const lista = (v: unknown, que: string): unknown[] =>
    Array.isArray(v) && v.length <= 500 ? v : fail(400, `Faltan ${que}`);
  const lineas = (lista(b.lineas, 'las cosas que hacen falta') as Record<string, unknown>[]).map((n) => {
    const epi = optionalText(n.epi, 40) || null;
    const repuesto_id = optionalId(n.repuesto_id, 'Artículo');
    if ((epi === null) === (repuesto_id === null)) fail(400, 'Cada cosa es un EPI de la lista o un artículo');
    return { epi, repuesto_id, cantidad: optionalNumber(n.cantidad, 'Cantidad', 0.001, 1000) ?? 1 };
  });
  if (!lineas.length) fail(400, 'Pon al menos una cosa');
  if (new Set(lineas.map((n) => n.epi ?? n.repuesto_id)).size !== lineas.length) fail(400, 'Hay algo repetido');
  const personas = [
    ...new Set(
      lista(b.personas ?? [], 'las personas').map((p) => optionalId(p, 'Persona') ?? fail(400, 'Falta quién')),
    ),
  ];
  const mal = (await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM json_each(?1) j WHERE NOT EXISTS (SELECT 1 FROM epis WHERE codigo = j.value ->> 'epi')
           AND NOT EXISTS (SELECT 1 FROM repuestos WHERE id = j.value ->> 'repuesto_id')) AS cosas,
         (SELECT COUNT(*) FROM json_each(?2) j WHERE NOT EXISTS (SELECT 1 FROM relaciones r
           WHERE r.usuario_id = j.value AND r.organizacion_id = ?3)) AS personas`,
    )
    .bind(JSON.stringify(lineas), JSON.stringify(personas), org)
    .first<{ cosas: number; personas: number }>())!;
  if (mal.cosas) fail(400, 'Alguna de esas cosas no existe');
  if (mal.personas) fail(400, 'Alguna de esas personas no existe');
  return {
    ...{ org, nombre: text(b.nombre, 'el nombre', 120), motivo: text(b.motivo, 'de dónde sale', 300) },
    guardar: [
      db
        .prepare(
          `INSERT INTO dotacion_lineas (dotacion_id, epi, repuesto_id, cantidad)
           SELECT ${quien}, value ->> 'epi', value ->> 'repuesto_id', value ->> 'cantidad' FROM json_each(?)`,
        )
        .bind(JSON.stringify(lineas)),
      db
        .prepare(`INSERT INTO dotacion_personas (dotacion_id, persona_id) SELECT ${quien}, value FROM json_each(?)`)
        .bind(JSON.stringify(personas)),
    ],
  };
}

const apuntar = (c: Context<AppEnv>, org: number, detalle: string) =>
  auditar(c, { organizacion_id: org, accion: 'dotacion.cambio', modulo: 'almacen', objeto: 'dotaciones', detalle });

dotaciones.post('/', async (c) => {
  const b = await readOpBody<'postEntregasDotaciones'>(c);
  const f = await campos(c, b, '(SELECT MAX(id) FROM dotaciones)');
  const [res] = await c.env.DB.batch<{ id: number }>([
    c.env.DB.prepare('INSERT INTO dotaciones (organizacion_id, nombre, motivo) VALUES (?, ?, ?) RETURNING id').bind(
      ...[f.org, f.nombre, f.motivo],
    ),
    ...f.guardar,
    apuntar(c, f.org, `Alta: ${f.nombre}`),
  ]);
  return reply<'postEntregasDotaciones'>(c, { id: res!.results[0]!.id }, 201);
});

const existe = async (c: Context<AppEnv>): Promise<{ id: number; nombre: string }> =>
  (await c.env.DB.prepare('SELECT id, nombre FROM dotaciones WHERE id = ? AND organizacion_id = ?')
    .bind(param(c), orgDe(c.get('user')))
    .first<{ id: number; nombre: string }>()) ?? fail(404, 'Esa dotación no existe');

dotaciones.put('/:id', async (c) => {
  const db = c.env.DB;
  const { id } = await existe(c);
  const f = await campos(c, await readOpBody<'putEntregasDotacionesById'>(c), String(id));
  await db.batch([
    db.prepare('UPDATE dotaciones SET nombre = ?, motivo = ? WHERE id = ?').bind(f.nombre, f.motivo, id),
    db.prepare('DELETE FROM dotacion_lineas WHERE dotacion_id = ?').bind(id),
    db.prepare('DELETE FROM dotacion_personas WHERE dotacion_id = ?').bind(id),
    ...f.guardar,
    apuntar(c, f.org, `Cambio: ${f.nombre}`),
  ]);
  return reply<'putEntregasDotacionesById'>(c, { ok: true });
});

dotaciones.delete('/:id', async (c) => {
  const d = await existe(c);
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM dotaciones WHERE id = ?').bind(d.id),
    apuntar(c, orgDe(c.get('user')), `Baja: ${d.nombre}`),
  ]);
  return reply<'deleteEntregasDotacionesById'>(c, { ok: true });
});
