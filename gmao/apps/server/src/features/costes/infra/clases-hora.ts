import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { flag, optionalNumber, param, text } from '../../../shared/http.ts';

/**
 * Las horas que se pagan con recargo, las que diga cada empresa: los tantos por ciento dependen de su convenio. Se monta
 * en /api/clases-hora.
 */
export const clasesHora = new Hono<AppEnv>();

/** Quien apunta horas ve los nombres; el recargo, solo quien ve los costes. */
clasesHora.get('/', async (c) => {
  const u = c.get('user');
  const ve = tiene(u, 'costes.ver');
  const { results } = await c.env.DB.prepare(
    'SELECT id, nombre, recargo_pct, retirada FROM clases_hora WHERE organizacion_id = ? ORDER BY retirada, nombre, id',
  )
    .bind(orgDe(u))
    .all<{ id: number; nombre: string; recargo_pct: number; retirada: number }>();
  return reply<'getClasesHora'>(c, {
    puede: tiene(u, 'costes.gestionar'),
    clases: results.map((x) => ({
      ...{ id: x.id, nombre: x.nombre, retirada: Boolean(x.retirada) },
      recargo_pct: ve ? x.recargo_pct : null,
    })) satisfies OpResponse<'getClasesHora'>['clases'],
  });
});

const leer = (b: { nombre?: unknown; recargo_pct?: unknown }) => ({
  nombre: text(b.nombre, 'el nombre', 60),
  recargo: optionalNumber(b.recargo_pct, 'Recargo', 0, 500) ?? fail(400, 'Falta el recargo'),
});

clasesHora.post('/', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const x = leer(await readOpBody<'postClasesHora'>(c));
  if (
    await db
      .prepare('SELECT 1 FROM clases_hora WHERE organizacion_id = ? AND lower(nombre) = lower(?)')
      .bind(org, x.nombre)
      .first()
  )
    fail(409, 'Ya hay horas con ese nombre');
  const r = await db
    .prepare('INSERT INTO clases_hora (organizacion_id, nombre, recargo_pct) VALUES (?, ?, ?)')
    .bind(org, x.nombre, x.recargo)
    .run();
  await auditar(c, {
    ...{ accion: 'costes.clase_hora', modulo: 'costes', objeto: `clase_hora:${r.meta.last_row_id}` },
    detalle: `${x.nombre}, ${x.recargo} %`,
  }).run();
  return reply<'postClasesHora'>(c, { id: r.meta.last_row_id }, 201);
});

/** El recargo nuevo vale para las horas que se apunten desde ahora. */
clasesHora.put('/:id', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const id = param(c);
  const b = await readOpBody<'putClasesHoraById'>(c);
  const x = leer(b);
  const r = await db
    .prepare('UPDATE clases_hora SET nombre = ?, recargo_pct = ?, retirada = ? WHERE id = ? AND organizacion_id = ?')
    .bind(x.nombre, x.recargo, flag(b.retirada, false), id, orgDe(c.get('user')))
    .run();
  if (!r.meta.changes) fail(404, 'Esas horas no existen');
  await auditar(c, {
    ...{ accion: 'costes.clase_hora', modulo: 'costes', objeto: `clase_hora:${id}` },
    detalle: `${x.nombre}, ${x.recargo} %`,
  }).run();
  return reply<'putClasesHoraById'>(c, { ok: true });
});
