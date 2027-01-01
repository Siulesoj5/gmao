import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, tiene } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalDate, optionalId, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { comprobarPersona } from '../../mejora/infra/http.ts';
import { type Notificacion, sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { buscarOrden, type FilaOrden } from './d1-repo.ts';
import { DELICADA } from './validacion.ts';

/** Lo que queda pendiente al dar por buena una orden (ADR 0140). Se monta en /api/ordenes. */
export const condiciones = new Hono<AppEnv>();

const MAXIMO = 10;
type Condicion = OpResponse<'getOrdenesById'>['condiciones'][number];

const enEspanol = (dia: string) => dia.split('-').reverse().join('/');
const esDelicada = async (db: D1Database, orden: number): Promise<boolean> =>
  Boolean(await db.prepare(`SELECT 1 FROM ordenes o WHERE o.id = ? AND ${DELICADA}`).bind(orden).first());

/** Lo que enseña la ficha: lo que quedó y si al validarla se puede dejar algo. */
export async function condicionesDe(
  db: D1Database,
  u: SessionUser,
  o: FilaOrden,
): Promise<{ condiciones: Condicion[]; admite_condiciones: boolean }> {
  type Fila = Omit<Condicion, 'puede'> & { responsable_id: number | null };
  const { results } = await db
    .prepare(
      `SELECT x.id, x.que, x.responsable_id, p.nombre AS responsable, x.limite, x.hecha, h.nombre AS hecha_por, x.como
       FROM orden_condiciones x LEFT JOIN usuarios p ON p.id = x.responsable_id LEFT JOIN usuarios h ON h.id = x.hecha_por
       WHERE x.orden_id = ? ORDER BY x.hecha IS NOT NULL, x.limite, x.id`,
    )
    .bind(o.id)
    .all<Fila>();
  return {
    condiciones: results.map((x) => ({
      ...x,
      puede: x.hecha === null && (x.responsable_id === u.id || tiene(u, 'ordenes.planificar')),
    })),
    admite_condiciones: o.estado === 'terminada' && !(await esDelicada(db, o.id)),
  };
}

/** Las sentencias de dejar algo pendiente al validar la orden, y lo que se apunta en el historial. */
export async function sentenciasCondiciones(
  db: D1Database,
  u: SessionUser,
  o: FilaOrden,
  lista: unknown,
): Promise<{ sentencias: D1PreparedStatement[]; texto: string }> {
  if (lista === undefined || (Array.isArray(lista) && !lista.length)) return { sentencias: [], texto: '' };
  if (!Array.isArray(lista) || lista.length > MAXIMO) fail(400, `Como mucho se dejan ${MAXIMO} cosas pendientes`);
  if (await esDelicada(db, o.id))
    fail(409, 'En un trabajo con peligro o exigido por ley no puede quedar nada pendiente: devuélvelo al técnico');
  const hoy = nowStamp().slice(0, 10);
  const leidas = lista.map((x: Record<string, unknown> | null) => ({
    que: text(x?.que, 'qué queda pendiente', 300),
    responsable: optionalId(x?.responsable_id, 'Quién se encarga') ?? fail(400, 'Falta quién se encarga'),
    limite: optionalDate(x?.limite, 'Para cuándo') ?? fail(400, 'Falta para cuándo'),
  }));
  if (leidas.some((x) => x.limite < hoy)) fail(400, 'La fecha de lo que queda pendiente ya ha pasado');
  for (const id of new Set(leidas.map((x) => x.responsable))) await comprobarPersona(db, id, orgDe(u));
  return {
    sentencias: leidas.flatMap((x) => [
      db
        .prepare(
          'INSERT INTO orden_condiciones (orden_id, que, responsable_id, limite, creada_por) VALUES (?, ?, ?, ?, ?)',
        )
        .bind(o.id, x.que, x.responsable, x.limite, u.id),
      ...sentenciasNotificar(db, {
        para: [x.responsable],
        organizacion: orgDe(u),
        tipo: 'accion',
        texto: `Orden ${o.id} (${o.activo_codigo}): queda para ti «${x.que}», antes del ${enEspanol(x.limite)}`.slice(
          0,
          300,
        ),
        enlace: `/ordenes/${o.id}`,
        salvo: u.id,
      }),
    ]),
    texto: `Queda pendiente: ${leidas.map((x) => `${x.que} (antes del ${enEspanol(x.limite)})`).join('; ')}`,
  };
}

/** Lo que sigue pendiente de órdenes ya cerradas. Quien no ve todas las órdenes ve lo suyo. */
condiciones.get('/condiciones', async (c) => {
  const u = c.get('user');
  const todas = tiene(u, 'ordenes.ver_todas');
  const { results } = await c.env.DB.prepare(
    `SELECT x.id, x.orden_id, x.que, p.nombre AS responsable, x.limite, a.codigo AS activo_codigo
     FROM orden_condiciones x JOIN ordenes o ON o.id = x.orden_id JOIN activos a ON a.id = o.activo_id
     LEFT JOIN usuarios p ON p.id = x.responsable_id
     WHERE x.hecha IS NULL AND ${filtroActivos(u)}${todas ? '' : ' AND x.responsable_id = ?'} ORDER BY x.limite, x.id LIMIT 200`,
  )
    .bind(...(todas ? [] : [u.id]))
    .all<OpResponse<'getOrdenesCondiciones'>[number]>();
  return reply<'getOrdenesCondiciones'>(c, results);
});

async function buscar(db: D1Database, orden: FilaOrden, id: number) {
  const x = await db
    .prepare(
      'SELECT id, que, responsable_id, limite, creada_por, hecha FROM orden_condiciones WHERE id = ? AND orden_id = ?',
    )
    .bind(id, orden.id)
    .first<{
      id: number;
      que: string;
      responsable_id: number | null;
      limite: string;
      creada_por: number | null;
      hecha: string | null;
    }>();
  return x ?? fail(404, 'Eso no quedó pendiente en esta orden');
}
const aclarar = (db: D1Database, orden: number, texto: string, quien: number) =>
  db
    .prepare('INSERT INTO orden_adendas (orden_id, texto, usuario_id) VALUES (?, ?, ?)')
    .bind(orden, texto.slice(0, 2000), quien);

/** La orden ya está cerrada, así que lo que pase después se añade como aclaración. */
condiciones.post('/:id/condiciones/:condicion/hecha', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const o = await buscarOrden(db, param(c), u);
  const x = await buscar(db, o, param(c, 'condicion'));
  if (x.responsable_id !== u.id && !tiene(u, 'ordenes.planificar'))
    fail(403, 'Lo dice quien se encarga o quien planifica');
  const como = text((await readOpBody<'postOrdenesByIdCondicionesByCondicionHecha'>(c)).como, 'qué se ha hecho', 500);
  await db.batch([
    exigir(db, '(SELECT hecha IS NULL FROM orden_condiciones WHERE id = ?)', x.id),
    db
      .prepare('UPDATE orden_condiciones SET hecha = ?, hecha_por = ?, como = ? WHERE id = ?')
      .bind(nowStamp(), u.id, como, x.id),
    aclarar(db, o.id, `Hecho lo que quedaba pendiente, «${x.que}»: ${como}`, u.id),
    ...(x.creada_por === null
      ? []
      : sentenciasNotificar(db, {
          para: [x.creada_por],
          tipo: 'accion',
          texto: `Orden ${o.id} (${o.activo_codigo}): hecho «${x.que}»`.slice(0, 300),
          enlace: `/ordenes/${o.id}`,
          salvo: u.id,
        })),
  ]);
  return reply<'postOrdenesByIdCondicionesByCondicionHecha'>(c, { ok: true });
});

/** Cambiar de persona o de fecha, diciendo por qué. */
condiciones.put('/:id/condiciones/:condicion', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  if (!tiene(u, 'ordenes.planificar')) fail(403, 'No tienes permiso para esto');
  const o = await buscarOrden(db, param(c), u);
  const x = await buscar(db, o, param(c, 'condicion'));
  const b = await readOpBody<'putOrdenesByIdCondicionesByCondicion'>(c);
  const responsable = optionalId(b.responsable_id, 'Quién se encarga') ?? fail(400, 'Falta quién se encarga');
  const limite = optionalDate(b.limite, 'Para cuándo') ?? fail(400, 'Falta para cuándo');
  const motivo = text(b.motivo, 'por qué se cambia', 500);
  if (limite !== x.limite && limite < nowStamp().slice(0, 10)) fail(400, 'Esa fecha ya ha pasado');
  await comprobarPersona(db, responsable, orgDe(u));
  await db.batch([
    exigir(db, '(SELECT hecha IS NULL FROM orden_condiciones WHERE id = ?)', x.id),
    db
      .prepare('UPDATE orden_condiciones SET responsable_id = ?, limite = ? WHERE id = ?')
      .bind(responsable, limite, x.id),
    aclarar(db, o.id, `Lo que queda pendiente, «${x.que}», pasa al ${enEspanol(limite)}: ${motivo}`, u.id),
    ...(responsable === x.responsable_id
      ? []
      : sentenciasNotificar(db, {
          para: [responsable],
          organizacion: orgDe(u),
          tipo: 'accion',
          texto: `Orden ${o.id} (${o.activo_codigo}): queda para ti «${x.que}», antes del ${enEspanol(limite)}`.slice(
            0,
            300,
          ),
          enlace: `/ordenes/${o.id}`,
          salvo: u.id,
        })),
  ]);
  return reply<'putOrdenesByIdCondicionesByCondicion'>(c, { ok: true });
});

/** Cada noche: lo que se pasó de fecha, a quien se encarga y a quien planifica. Una vez por fecha. */
export async function avisosDeCondiciones(db: D1Database, hoy: string): Promise<Notificacion[]> {
  const { results } = await db
    .prepare(
      `SELECT x.id, x.orden_id, x.que, x.limite, x.responsable_id, a.codigo, a.organizacion_id FROM orden_condiciones x
       JOIN ordenes o ON o.id = x.orden_id JOIN activos a ON a.id = o.activo_id WHERE x.hecha IS NULL AND x.limite < ?`,
    )
    .bind(hoy)
    .all<{
      id: number;
      orden_id: number;
      que: string;
      limite: string;
      responsable_id: number | null;
      codigo: string;
      organizacion_id: number;
    }>();
  return results.flatMap((x) => {
    const comun = {
      tipo: 'accion' as const,
      organizacion: x.organizacion_id,
      enlace: `/ordenes/${x.orden_id}`,
      texto: `Orden ${x.orden_id} (${x.codigo}): «${x.que}» tenía que estar el ${enEspanol(x.limite)}`.slice(0, 300),
    };
    const clave = `condicion:${x.id}:${x.limite}`;
    return [
      {
        ...comun,
        para: 'ordenes.planificar' as const,
        clave,
        ...(x.responsable_id ? { salvo: x.responsable_id } : {}),
      },
      ...(x.responsable_id ? [{ ...comun, para: [x.responsable_id], clave: `${clave}:suya` }] : []),
    ];
  });
}
