import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { momento, nowStamp, oneOf, optionalDate, param, text } from '../../../shared/http.ts';
import { DIAS_MAXIMOS, GRAVEDADES, gravedadDe, sePuedeAplazar, TIPOS, tiposDe } from '../domain/tipos.ts';

/** Los avisos de cada persona: los suyos y nada más. Se monta en /api/notificaciones. */
export const notificaciones = new Hono<AppEnv>();

interface Fila {
  id: number;
  tipo: string;
  texto: string;
  enlace: string;
  creada: string;
  leida: string | null;
  aplazada_hasta: string | null;
  aplazada_motivo: string;
  resuelto: number;
}

/** El número del final de un enlace como «/ordenes/12». */
const numero = (ruta: string) =>
  `CASE WHEN n.enlace GLOB '${ruta}/[0-9]*' THEN CAST(substr(n.enlace, ${ruta.length + 2}) AS INTEGER) END`;
/** Si lo que avisaba ya está hecho. Solo se dice de lo que se puede comprobar en su ficha. */
const RESUELTO = `CASE
  WHEN n.tipo IN ('averia_urgente', 'asignada', 'plazo') THEN COALESCE((SELECT o.estado IN ('terminada', 'cerrada', 'cancelada')
    FROM ordenes o WHERE o.id = ${numero('/ordenes')}), 0)
  WHEN n.tipo = 'pedido_tarde' THEN COALESCE((SELECT p.estado IN ('recibido', 'cancelado')
    FROM pedidos p WHERE p.id = ${numero('/almacen/pedidos')}), 0)
  WHEN n.tipo = 'accion' THEN COALESCE((SELECT q.estado <> 'abierta'
    FROM no_conformidades q WHERE q.id = ${numero('/no-conformidades')}), 0)
  ELSE 0 END`;
const COLUMNAS = `n.id, n.tipo, n.texto, n.enlace, n.creada, n.leida, n.aplazada_hasta, n.aplazada_motivo,
  ${RESUELTO} AS resuelto`;
const APLAZADA = "COALESCE(n.aplazada_hasta, '') > datetime('now')";
/** Lo que sale en la campana: ni lo aplazado ni los tipos que la persona no quiere. */
const EN_CAMPANA = `n.usuario_id = ? AND NOT (${APLAZADA})
  AND n.tipo NOT IN (SELECT x.tipo FROM notificacion_silencios x WHERE x.usuario_id = n.usuario_id)`;
/** Primero lo que no se ha leído, de más a menos urgente; después, lo último que llegó. */
const ORDEN = `n.leida IS NOT NULL, CASE WHEN n.leida IS NULL THEN CASE n.tipo ${Object.keys(TIPOS)
  .map((t) => `WHEN '${t}' THEN ${GRAVEDADES.indexOf(gravedadDe(t))}`)
  .join(' ')} ELSE ${GRAVEDADES.length} END END, n.id DESC`;

const salida = (f: Fila) => ({
  ...f,
  gravedad: gravedadDe(f.tipo),
  resuelto: !!f.resuelto,
  se_puede_aplazar: sePuedeAplazar(f.tipo),
});

notificaciones.get('/', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const { results } = await db
    .prepare(`SELECT ${COLUMNAS} FROM notificaciones n WHERE ${EN_CAMPANA} ORDER BY ${ORDEN} LIMIT 50`)
    .bind(u.id)
    .all<Fila>();
  const sin = await db
    .prepare(`SELECT COUNT(*) AS n FROM notificaciones n WHERE ${EN_CAMPANA} AND n.leida IS NULL`)
    .bind(u.id)
    .first<{ n: number }>();
  return reply<'getNotificaciones'>(c, { sin_leer: sin?.n ?? 0, lista: results.map(salida) });
});

const VER = {
  todos: '1 = 1',
  sin_leer: `n.leida IS NULL AND NOT (${APLAZADA})`,
  leidos: 'n.leida IS NOT NULL',
  aplazados: APLAZADA,
  resueltos: `(${RESUELTO}) = 1`,
} as const;
const POR_PAGINA = 50;

/** Todos los avisos propios, también los aplazados y los de los tipos que no salen en la campana. */
notificaciones.get('/historial', async (c) => {
  const q = (n: string) => c.req.query(n) || undefined;
  const ver = oneOf(q('ver') ?? 'todos', Object.keys(VER) as (keyof typeof VER)[], 'qué avisos');
  const gravedad = q('gravedad') && oneOf(q('gravedad'), GRAVEDADES, 'la urgencia');
  const desde = optionalDate(q('desde'), 'Desde');
  const hasta = optionalDate(q('hasta'), 'Hasta');
  const pagina = Math.max(1, Math.trunc(Number(q('pagina')) || 1));
  const donde = `n.usuario_id = ? AND ${VER[ver]} AND (? IS NULL OR n.tipo = ?)
    AND (? IS NULL OR n.tipo IN (SELECT value FROM json_each(?)))
    AND (? IS NULL OR n.creada >= ?) AND (? IS NULL OR n.creada < date(?, '+1 day'))`;
  const tipo = q('tipo') ?? null;
  const tipos = gravedad ? JSON.stringify(tiposDe(gravedad)) : null;
  const valores = [c.get('user').id, tipo, tipo, tipos, tipos, desde, desde, hasta, hasta];
  const db = c.env.DB;
  const total = await db
    .prepare(`SELECT COUNT(*) AS n FROM notificaciones n WHERE ${donde}`)
    .bind(...valores)
    .first<{ n: number }>();
  const { results } = await db
    .prepare(`SELECT ${COLUMNAS} FROM notificaciones n WHERE ${donde} ORDER BY n.id DESC LIMIT ? OFFSET ?`)
    .bind(...valores, POR_PAGINA, (pagina - 1) * POR_PAGINA)
    .all<Fila>();
  return reply<'getNotificacionesHistorial'>(c, {
    total: total?.n ?? 0,
    paginas: Math.max(1, Math.ceil((total?.n ?? 0) / POR_PAGINA)),
    lista: results.map(salida),
  });
});

notificaciones.get('/preferencias', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT tipo FROM notificacion_silencios WHERE usuario_id = ?')
    .bind(c.get('user').id)
    .all<{ tipo: string }>();
  const silenciados = new Set(results.map((x) => x.tipo));
  return reply<'getNotificacionesPreferencias'>(
    c,
    Object.entries(TIPOS).map(([tipo, t]) => ({
      ...{ tipo, nombre: t.nombre, gravedad: t.gravedad },
      ...{ en_campana: !silenciados.has(tipo), se_puede_quitar: sePuedeAplazar(tipo) },
    })),
  );
});

/** Los tipos que no se quieren en la campana. Los más urgentes salen siempre. */
notificaciones.put('/preferencias', async (c) => {
  const u = c.get('user');
  const b = await readOpBody<'putNotificacionesPreferencias'>(c);
  const fuera = [...new Set((Array.isArray(b.fuera) ? b.fuera : []).map(String))];
  for (const t of fuera) {
    if (!(t in TIPOS)) fail(400, 'Ese tipo de aviso no existe');
    if (!sePuedeAplazar(t)) fail(400, 'Las averías urgentes salen siempre');
  }
  const db = c.env.DB;
  await db.batch([
    db.prepare('DELETE FROM notificacion_silencios WHERE usuario_id = ?').bind(u.id),
    db
      .prepare('INSERT INTO notificacion_silencios (usuario_id, tipo) SELECT ?, value FROM json_each(?)')
      .bind(u.id, JSON.stringify(fuera)),
  ]);
  return reply<'putNotificacionesPreferencias'>(c, { ok: true });
});

/** Marca como leídas las que se digan, o todas las que están a la vista. */
notificaciones.post('/leidas', async (c) => {
  const u = c.get('user');
  const b = await readOpBody<'postNotificacionesLeidas'>(c);
  const ids = Array.isArray(b.ids) ? b.ids.map(Number).filter((n) => Number.isInteger(n) && n > 0) : null;
  const sql = `UPDATE notificaciones SET leida = ? WHERE usuario_id = ? AND leida IS NULL${
    ids
      ? ` AND id IN (${ids.map(() => '?').join(', ') || 'NULL'})`
      : " AND COALESCE(aplazada_hasta, '') <= datetime('now')"
  }`;
  await c.env.DB.prepare(sql)
    .bind(nowStamp(), u.id, ...(ids ?? []))
    .run();
  return reply<'postNotificacionesLeidas'>(c, { ok: true });
});

/** Vuelve a dejar un aviso como no leído (solo los propios). */
notificaciones.post('/:id/no-leida', async (c) => {
  const r = await c.env.DB.prepare('UPDATE notificaciones SET leida = NULL WHERE id = ? AND usuario_id = ?')
    .bind(param(c), c.get('user').id)
    .run();
  if (!r.meta.changes) fail(404, 'Ese aviso no existe');
  return reply<'postNotificacionesByIdNoLeida'>(c, { ok: true });
});

/** Deja un aviso para más tarde: hasta entonces no sale en la campana, y después vuelve sin leer. */
notificaciones.put('/:id/aplazar', async (c) => {
  const b = await readOpBody<'putNotificacionesByIdAplazar'>(c);
  const db = c.env.DB;
  const n = await db
    .prepare('SELECT id, tipo FROM notificaciones WHERE id = ? AND usuario_id = ?')
    .bind(param(c), c.get('user').id)
    .first<{ id: number; tipo: string }>();
  if (!n) return fail(404, 'Ese aviso no existe');
  const hasta = momento(b.hasta, 'Hasta cuándo');
  if (hasta) {
    if (!sePuedeAplazar(n.tipo)) fail(409, 'Una avería urgente no se puede dejar para más tarde');
    if (hasta <= nowStamp()) fail(400, 'Hasta cuándo: tiene que ser más adelante');
    if (hasta > nowStamp(new Date(Date.now() + DIAS_MAXIMOS * 86_400_000)))
      fail(400, `Como mucho, ${DIAS_MAXIMOS} días`);
  }
  await db
    .prepare('UPDATE notificaciones SET aplazada_hasta = ?, aplazada_motivo = ?, leida = NULL WHERE id = ?')
    .bind(hasta, hasta ? text(b.motivo, 'por qué', 200) : '', n.id)
    .run();
  return reply<'putNotificacionesByIdAplazar'>(c, { ok: true });
});

/** Borra un aviso de la campana (solo los propios). Lo que avisaba sigue donde estaba. */
notificaciones.delete('/:id', async (c) => {
  const r = await c.env.DB.prepare('DELETE FROM notificaciones WHERE id = ? AND usuario_id = ?')
    .bind(param(c), c.get('user').id)
    .run();
  if (!r.meta.changes) fail(404, 'Ese aviso no existe');
  return reply<'deleteNotificacionesById'>(c, { ok: true });
});
