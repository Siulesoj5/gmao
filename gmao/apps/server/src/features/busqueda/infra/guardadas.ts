import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { param, text } from '../../../shared/http.ts';
import { leerPara, limpiarConsulta } from '../domain/guardadas.ts';

/**
 * Búsquedas de órdenes guardadas con un nombre, para uno mismo o para otros. Solo guardan los filtros: quien abre una
 * compartida ve las órdenes que ya podía ver, y quien solo consulta no guarda ninguna (ADR 0098). Se monta en /api/busquedas-guardadas.
 */
export const guardadas = new Hono<AppEnv>();

const MAXIMO = 50;

const entra = (c: Context<AppEnv>) => {
  const u = c.get('user');
  if (!(['ordenes.ver_todas', 'ordenes.avisar', 'ordenes.ejecutar'] as const).some((p) => tiene(u, p)))
    fail(403, 'No tienes permiso para esto');
  return u;
};

const leer = async (c: Context<AppEnv>) => {
  const b = await readOpBody<'postBusquedasGuardadas'>(c);
  const para = leerPara(b.para);
  if (para) requirePermiso(c, 'ordenes.planificar');
  return { nombre: text(b.nombre, 'el nombre', 60), consulta: limpiarConsulta(b.consulta), para };
};

/** Una que la persona puede ver: suya o compartida con ella. */
const buscar = async (c: Context<AppEnv>) => {
  const u = c.get('user');
  return (
    (await c.env.DB.prepare(
      `SELECT id, usuario_id, nombre FROM busquedas_guardadas
       WHERE id = ? AND organizacion_id = ? AND (usuario_id = ? OR para IN ('todos', ?))`,
    )
      .bind(param(c), orgDe(u), u.id, u.rol)
      .first<{ id: number; usuario_id: number; nombre: string }>()) ?? fail(404, 'Esa búsqueda no existe')
  );
};

guardadas.get('/', async (c) => {
  const u = entra(c);
  const { results } = await c.env.DB.prepare(
    `SELECT x.id, x.nombre, x.consulta, x.para, x.usuario_id, p.nombre AS de
     FROM busquedas_guardadas x JOIN usuarios p ON p.id = x.usuario_id
     WHERE x.organizacion_id = ? AND (x.usuario_id = ? OR x.para IN ('todos', ?))
     ORDER BY x.usuario_id <> ?, x.nombre, x.id`,
  )
    .bind(orgDe(u), u.id, u.rol, u.id)
    .all<{ id: number; nombre: string; consulta: string; para: string; usuario_id: number; de: string }>();
  return reply<'getBusquedasGuardadas'>(
    c,
    results.map(({ usuario_id, ...x }) => {
      const mia = usuario_id === u.id;
      return { ...x, mia, se_quita: mia || tiene(u, 'ordenes.planificar') };
    }),
  );
});

guardadas.post('/', async (c) => {
  requirePermiso(c, 'ordenes.avisar');
  const u = c.get('user');
  const x = await leer(c);
  const nueva = await c.env.DB.prepare(
    `INSERT INTO busquedas_guardadas (organizacion_id, usuario_id, nombre, consulta, para)
     SELECT ?1, ?2, ?3, ?4, ?5 WHERE (SELECT COUNT(*) FROM busquedas_guardadas WHERE usuario_id = ?2) < ${MAXIMO}
     RETURNING id`,
  )
    .bind(orgDe(u), u.id, x.nombre, x.consulta, x.para)
    .first<{ id: number }>();
  if (!nueva) fail(409, `Ya tienes ${MAXIMO} búsquedas guardadas: borra alguna`);
  return reply<'postBusquedasGuardadas'>(c, { id: nueva.id }, 201);
});

guardadas.put('/:id', async (c) => {
  requirePermiso(c, 'ordenes.avisar');
  const u = c.get('user');
  const ya = await buscar(c);
  if (ya.usuario_id !== u.id) fail(403, 'Solo la cambia quien la guardó');
  const x = await leer(c);
  await c.env.DB.prepare('UPDATE busquedas_guardadas SET nombre = ?, consulta = ?, para = ? WHERE id = ?')
    .bind(x.nombre, x.consulta, x.para, ya.id)
    .run();
  return reply<'putBusquedasGuardadasById'>(c, { ok: true });
});

/** Quien planifica puede quitar también las compartidas por otros: su dueño puede haberse ido. */
guardadas.delete('/:id', async (c) => {
  requirePermiso(c, 'ordenes.avisar');
  const u = c.get('user');
  const ya = await buscar(c);
  const ajena = ya.usuario_id !== u.id;
  if (ajena) requirePermiso(c, 'ordenes.planificar');
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM busquedas_guardadas WHERE id = ?').bind(ya.id),
    ...(ajena
      ? [
          auditar(c, {
            ...{ organizacion_id: orgDe(u), accion: 'busqueda.quitar', modulo: 'ordenes' },
            ...{ objeto: `busqueda:${ya.id}`, detalle: ya.nombre },
          }),
        ]
      : []),
  ]);
  return reply<'deleteBusquedasGuardadasById'>(c, { ok: true });
});
