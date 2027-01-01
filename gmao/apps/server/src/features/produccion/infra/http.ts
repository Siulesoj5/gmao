import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { anotarCorreccion, diaEnTexto, RECIEN } from '../../../shared/correcciones.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate, oneOf, optionalInteger, param } from '../../../shared/http.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { errorRegistro, oee, oeeConjunto, type RegistroProduccion, sumar } from '../domain/oee.ts';

type Registro = OpResponse<'getProduccion'>[number];

/**
 * Producción de cada máquina por turno (piezas, piezas buenas y paradas) y el OEE que sale de ella. Se monta en /api
 * (rutas /produccion y /oee).
 */
export const produccion = new Hono<AppEnv>();

const TURNOS = ['mañana', 'tarde', 'noche'] as const;
const hoy = () => new Date().toISOString().slice(0, 10);

function periodo(desde: unknown, hasta: unknown) {
  const h = isoDate(hasta) ?? hoy();
  const d = isoDate(desde) ?? sumarDias(h, -29);
  if (h < d) fail(400, 'El final va antes que el principio');
  return { desde: d, hasta: h };
}

produccion.get('/produccion', async (c) => {
  const u = c.get('user');
  if (!tiene(u, 'produccion.registrar') && !tiene(u, 'indicadores.ver')) fail(403, 'No tienes permiso para esto');
  const { desde, hasta } = periodo(c.req.query('desde'), c.req.query('hasta'));
  const activoId = Number(c.req.query('activo_id')) || null;
  const { results } = await c.env.DB.prepare(
    `SELECT p.id, p.activo_id, a.codigo AS activo_codigo, p.fecha, p.turno, p.minutos_planificados, p.minutos_parada,
       p.piezas, p.piezas_buenas, u.nombre AS usuario, p.usuario_id
     FROM produccion p JOIN activos a ON a.id = p.activo_id LEFT JOIN usuarios u ON u.id = p.usuario_id
     WHERE p.fecha BETWEEN ? AND ? AND ${filtroActivos(u)} AND (? IS NULL OR p.activo_id = ?)
     ORDER BY p.fecha DESC, a.codigo, p.turno`,
  )
    .bind(desde, hasta, activoId, activoId)
    .all<Registro>();
  return reply<'getProduccion'>(c, results);
});

type Guardada = RegistroProduccion & {
  id: number;
  activo_id: number;
  fecha: string;
  turno: string;
  recien: 0 | 1;
};
const dice = (x: RegistroProduccion & { fecha: string; turno: string }) =>
  `${diaEnTexto(x.fecha)}${x.turno ? `, ${x.turno}` : ''}: ${x.minutos_planificados} min previstos, ${x.minutos_parada} de parada, ${x.piezas} piezas, ${x.piezas_buenas} buenas`;

/** Apuntar la producción de un turno. Si ya estaba apuntada (misma máquina, día y turno), se corrige. */
produccion.post('/produccion', async (c) => {
  requirePermiso(c, 'produccion.registrar');
  const db = c.env.DB;
  const b = await readOpBody<'postProduccion'>(c);
  const activoId = Number(b.activo_id) || fail(400, 'Elige la máquina');
  if (
    !(await db
      .prepare(`SELECT 1 FROM activos a WHERE a.id = ? AND ${filtroActivos(c.get('user'))}`)
      .bind(activoId)
      .first())
  )
    fail(400, 'Esa máquina no existe');
  const fecha = isoDate(b.fecha) ?? fail(400, 'Fecha no válida');
  if (fecha > hoy()) fail(400, 'La fecha no puede ser futura');
  const r: RegistroProduccion = {
    minutos_planificados:
      optionalInteger(b.minutos_planificados, 'Tiempo planificado', 1, 1440) ??
      fail(400, 'Falta el tiempo planificado'),
    minutos_parada: optionalInteger(b.minutos_parada, 'Paradas', 0, 1440) ?? 0,
    piezas: optionalInteger(b.piezas, 'Piezas', 0, 1e7) ?? 0,
    piezas_buenas: optionalInteger(b.piezas_buenas, 'Piezas buenas', 0, 1e7) ?? 0,
  };
  const error = errorRegistro(r);
  if (error) fail(400, error);
  const turno = b.turno ? oneOf(b.turno, TURNOS, 'Turno') : '';
  const ya = await db
    .prepare(`SELECT *, ${RECIEN} AS recien FROM produccion WHERE activo_id = ? AND fecha = ? AND turno = ?`)
    .bind(activoId, fecha, turno)
    .first<Guardada>();
  const nota = { activo_id: activoId, usuario_id: c.get('user').id };
  const [antes, despues] = ya ? [dice(ya), dice({ ...r, fecha, turno })] : ['', ''];
  if (ya && !ya.recien && antes !== despues)
    await anotarCorreccion(db, {
      ...{ ...nota, tipo: 'produccion', antes, despues, motivo: 'Se volvió a apuntar el mismo turno' },
    }).run();
  const fila = await db
    .prepare(
      `INSERT INTO produccion (activo_id, fecha, turno, minutos_planificados, minutos_parada, piezas, piezas_buenas,
         usuario_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (activo_id, fecha, turno) DO UPDATE SET minutos_planificados = excluded.minutos_planificados,
         minutos_parada = excluded.minutos_parada, piezas = excluded.piezas, piezas_buenas = excluded.piezas_buenas,
         usuario_id = excluded.usuario_id
       RETURNING id`,
    )
    .bind(activoId, fecha, turno, r.minutos_planificados, r.minutos_parada, r.piezas, r.piezas_buenas, c.get('user').id)
    .first<{ id: number }>();
  return reply<'postProduccion'>(c, { id: fila!.id }, 201);
});

produccion.delete('/produccion/:id', async (c) => {
  requirePermiso(c, 'produccion.registrar');
  const user = c.get('user');
  const todo = tiene(user, 'ordenes.planificar');
  const db = c.env.DB;
  const x =
    (await db
      .prepare(
        `SELECT p.*, p.${RECIEN} AS recien FROM produccion p JOIN activos a ON a.id = p.activo_id
         WHERE p.id = ? AND (? = 1 OR p.usuario_id = ?) AND ${filtroActivos(user)}`,
      )
      .bind(param(c), todo ? 1 : 0, user.id)
      .first<Guardada>()) ?? fail(404, 'Ese registro no existe o no es tuyo');
  await db.batch([
    ...(x.recien
      ? []
      : [
          anotarCorreccion(db, {
            ...{ tipo: 'produccion', activo_id: x.activo_id, antes: dice(x), despues: null },
            ...{ motivo: 'Se quitó el registro', usuario_id: user.id },
          }),
        ]),
    db.prepare('DELETE FROM produccion WHERE id = ?').bind(x.id),
  ]);
  return reply<'deleteProduccionById'>(c, { ok: true });
});

/** OEE de la planta, de cada máquina y de cada día del periodo (por defecto, los últimos 30 días). */
produccion.get('/oee', async (c) => {
  requirePermiso(c, 'indicadores.ver');
  const { desde, hasta } = periodo(c.req.query('desde'), c.req.query('hasta'));
  const { results } = await c.env.DB.prepare(
    `SELECT p.activo_id, a.codigo, a.nombre, a.ciclo_ideal_s, p.fecha, p.minutos_planificados, p.minutos_parada,
       p.piezas, p.piezas_buenas
     FROM produccion p JOIN activos a ON a.id = p.activo_id
     WHERE p.fecha BETWEEN ? AND ? AND ${filtroActivos(c.get('user'))} ORDER BY a.codigo, p.fecha`,
  )
    .bind(desde, hasta)
    .all<
      RegistroProduccion & {
        activo_id: number;
        codigo: string;
        nombre: string;
        ciclo_ideal_s: number | null;
        fecha: string;
      }
    >();
  const porMaquina = new Map<number, typeof results>();
  const porDia = new Map<string, typeof results>();
  for (const r of results) {
    porMaquina.set(r.activo_id, [...(porMaquina.get(r.activo_id) ?? []), r]);
    porDia.set(r.fecha, [...(porDia.get(r.fecha) ?? []), r]);
  }
  const maquinas = [...porMaquina.values()].map((rs) => {
    const { activo_id, codigo, nombre, ciclo_ideal_s } = rs[0]!;
    const totales = sumar(rs);
    return {
      activo_id,
      codigo,
      nombre,
      ciclo_ideal_s,
      registros: rs.length,
      ...totales,
      ...oee(totales, ciclo_ideal_s),
    };
  });
  const conjunto = (rs: typeof results) => {
    const grupos = new Map<number, typeof results>();
    for (const r of rs) grupos.set(r.activo_id, [...(grupos.get(r.activo_id) ?? []), r]);
    return oeeConjunto([...grupos.values()].map((g) => ({ totales: sumar(g), ciclo_ideal_s: g[0]!.ciclo_ideal_s })));
  };
  return reply<'getOee'>(c, {
    desde,
    hasta,
    planta: conjunto(results),
    maquinas,
    por_dia: [...porDia.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([fecha, rs]) => ({ fecha, ...conjunto(rs) })),
  });
});
