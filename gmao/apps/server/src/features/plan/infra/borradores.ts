import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate, optionalId, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { lectorDeFaltas } from '../../habilitaciones/infra/comprobar.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { comprobarAsignable } from '../../ordenes/infra/d1-repo.ts';
import { exigirMotivo, leerMotivo } from '../../ordenes/infra/fechas.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { medir, proponer } from '../domain/propuesta.ts';
import { lunesDe } from '../domain/semana.ts';
import { leerPlan } from './leer.ts';

/**
 * Planes en borrador de una semana: se mueven órdenes sin cambiar nada de verdad, se comparan y uno se lleva al plan de
 * una vez (ADR 0099). Se monta en /api/plan/borradores.
 */
export const borradores = new Hono<AppEnv>();

const MAXIMO = 10;
type Plan = OpResponse<'getPlan'>;
interface Borrador {
  id: number;
  lunes: string;
  nombre: string;
}
interface Cambio {
  borrador_id: number;
  orden_id: number;
  titulo: string;
  activo_codigo: string;
  fecha: string | null;
  persona_id: number | null;
  de_fecha: string | null;
  de_persona_id: number | null;
}

const buscar = async (c: Context<AppEnv>): Promise<Borrador> =>
  (await c.env.DB.prepare(
    'SELECT id, lunes, nombre FROM plan_borradores WHERE id = ? AND organizacion_id = ? AND publicado IS NULL',
  )
    .bind(param(c), orgDe(c.get('user')))
    .first<Borrador>()) ?? fail(404, 'Ese borrador no existe: puede que ya se haya llevado al plan');

/** Las órdenes que se han movido en los borradores que cumplen la condición (SQL fijo). */
const leerCambios = async (db: D1Database, cond: string, ...datos: (string | number)[]): Promise<Cambio[]> =>
  (
    await db
      .prepare(
        `SELECT x.borrador_id, x.orden_id, o.titulo, a.codigo AS activo_codigo, x.fecha, x.persona_id, x.de_fecha,
           x.de_persona_id
         FROM plan_borradores s JOIN plan_borrador_ordenes x ON x.borrador_id = s.id
         JOIN ordenes o ON o.id = x.orden_id JOIN activos a ON a.id = o.activo_id
         WHERE ${cond} ORDER BY x.borrador_id, x.orden_id`,
      )
      .bind(...datos)
      .all<Cambio>()
  ).results;

/** La orden ya no está donde estaba al moverla en el borrador, o ya no se puede planificar. */
const viejo = (plan: Plan, x: Cambio): boolean => {
  const o = plan.ordenes.find((y) => y.id === x.orden_id);
  return !o || o.fecha_programada !== x.de_fecha || o.asignado_id !== x.de_persona_id;
};

/** Cómo quedaría el plan con esos cambios. */
const conCambios = (plan: Plan, cambios: readonly Cambio[]): Plan['ordenes'] => {
  const de = new Map(cambios.map((x) => [x.orden_id, x]));
  return plan.ordenes.map((o) => {
    const x = de.get(o.id);
    return x ? { ...o, fecha_programada: x.fecha, asignado_id: x.persona_id } : o;
  });
};

const semanaDe = (c: Context<AppEnv>, lunes: string) => leerPlan(c.env.DB, c.get('user'), lunes, sumarDias(lunes, 6));

borradores.get('/', async (c) => {
  const lunes = lunesDe(isoDate(c.req.query('dia')) ?? fail(400, 'Falta el día'));
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const [plan, { results }, cambios] = await Promise.all([
    semanaDe(c, lunes),
    db
      .prepare(
        `SELECT s.id, s.nombre, s.creado, u.nombre AS creado_por FROM plan_borradores s
         LEFT JOIN usuarios u ON u.id = s.creado_por
         WHERE s.organizacion_id = ? AND s.lunes = ? AND s.publicado IS NULL ORDER BY s.id`,
      )
      .bind(org, lunes)
      .all<{ id: number; nombre: string; creado: string; creado_por: string | null }>(),
    leerCambios(db, 's.organizacion_id = ? AND s.lunes = ? AND s.publicado IS NULL', org, lunes),
  ]);
  const como = { desde: lunes, hasta: plan.hasta, reserva: plan.reserva };
  return reply<'getPlanBorradores'>(c, {
    reserva: plan.reserva,
    actual: medir(plan.ordenes, plan.personas, como),
    borradores: results.map((b) => {
      const suyos = cambios.filter((x) => x.borrador_id === b.id);
      return {
        ...b,
        medida: medir(conCambios(plan, suyos), plan.personas, como),
        cambios: suyos.map((x) => ({
          ...{ orden_id: x.orden_id, titulo: x.titulo, activo_codigo: x.activo_codigo },
          ...{ fecha_programada: x.fecha, asignado_id: x.persona_id, viejo: viejo(plan, x) },
        })),
      };
    }),
  });
});

borradores.post('/', async (c) => {
  const b = await readOpBody<'postPlanBorradores'>(c);
  const lunes = lunesDe(isoDate(b.dia) ?? fail(400, 'Falta el día'));
  const nombre = text(b.nombre, 'el nombre', 60);
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const hoy = new Date().toISOString().slice(0, 10);
  if (sumarDias(lunes, 6) < hoy) fail(409, 'Esa semana ya ha pasado');
  const plan = b.proponer ? await semanaDe(c, lunes) : null;
  const falta = plan
    ? await lectorDeFaltas(
        db,
        [...new Set(plan.ordenes.map((o) => o.activo_id))],
        plan.personas.map((p) => p.id),
        hoy,
      )
    : null;
  const r =
    plan && falta
      ? proponer(plan.ordenes, plan.personas, {
          ...{ hoy, reserva: plan.reserva, mover: Boolean(b.mover) },
          noPuede: (persona, activo) => falta(activo, persona).length > 0,
        })
      : { cambios: [], sin_sitio: [] };
  const orden = new Map((plan?.ordenes ?? []).map((o) => [o.id, o]));
  const [, nuevo] = await db.batch<{ id: number }>([
    exigir(
      db,
      `(SELECT COUNT(*) FROM plan_borradores WHERE organizacion_id = ? AND lunes = ? AND publicado IS NULL) < ${MAXIMO}`,
      org,
      lunes,
    ),
    db
      .prepare(
        'INSERT INTO plan_borradores (organizacion_id, lunes, nombre, creado_por) VALUES (?, ?, ?, ?) RETURNING id',
      )
      .bind(org, lunes, nombre, u.id),
    db
      .prepare(
        `INSERT INTO plan_borrador_ordenes (borrador_id, orden_id, fecha, persona_id, de_fecha, de_persona_id)
         SELECT (SELECT MAX(id) FROM plan_borradores), o.id, value ->> 'fecha', value ->> 'persona', o.fecha_programada,
           o.asignado_id FROM json_each(?) JOIN ordenes o ON o.id = value ->> 'id'`,
      )
      .bind(JSON.stringify(r.cambios)),
  ]);
  return reply<'postPlanBorradores'>(
    c,
    {
      id: nuevo!.results[0]!.id,
      cambios: r.cambios.length,
      sin_sitio: r.sin_sitio.map((x) => ({ orden_id: x.id, titulo: orden.get(x.id)!.titulo, motivo: x.motivo })),
    },
    201,
  );
});

borradores.delete('/:id', async (c) => {
  const b = await buscar(c);
  await c.env.DB.prepare('DELETE FROM plan_borradores WHERE id = ? AND publicado IS NULL').bind(b.id).run();
  return reply<'deletePlanBorradoresById'>(c, { ok: true });
});

borradores.put('/:id/ordenes/:orden', async (c) => {
  const borrador = await buscar(c);
  const db = c.env.DB;
  const u = c.get('user');
  const orden = param(c, 'orden');
  const plan = await semanaDe(c, borrador.lunes);
  const o =
    plan.ordenes.find((x) => x.id === orden) ??
    fail(409, 'Esa orden ya no se puede planificar esta semana: vuelve a cargar la página');
  const b = await readOpBody<'putPlanBorradoresByIdOrdenesByOrden'>(c);
  const fecha = b.fecha_programada === null ? null : (isoDate(b.fecha_programada) ?? fail(400, 'Fecha no válida'));
  if (fecha !== null && fecha !== o.fecha_programada && (fecha < plan.desde || fecha > plan.hasta))
    fail(400, 'En el borrador solo se ponen días de su semana');
  const persona = optionalId(b.asignado_id, 'Persona asignada');
  if (persona !== o.asignado_id) {
    if (persona !== null) await comprobarAsignable(db, persona, { org: orgDe(u), activoId: o.activo_id });
    else if (o.estado !== 'asignada') fail(409, 'Solo se quita la persona de una orden asignada sin empezar');
  }
  const igual = fecha === o.fecha_programada && persona === o.asignado_id;
  await (
    igual
      ? quitar(db, borrador.id, o.id)
      : db
          .prepare(
            `INSERT INTO plan_borrador_ordenes (borrador_id, orden_id, fecha, persona_id, de_fecha, de_persona_id)
             VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT DO UPDATE SET fecha = excluded.fecha, persona_id = excluded.persona_id,
               de_fecha = excluded.de_fecha, de_persona_id = excluded.de_persona_id`,
          )
          .bind(borrador.id, o.id, fecha, persona, o.fecha_programada, o.asignado_id)
  ).run();
  return reply<'putPlanBorradoresByIdOrdenesByOrden'>(c, { ok: true });
});

const quitar = (db: D1Database, borrador: number, orden: number) =>
  db.prepare('DELETE FROM plan_borrador_ordenes WHERE borrador_id = ? AND orden_id = ?').bind(borrador, orden);

borradores.delete('/:id/ordenes/:orden', async (c) => {
  const b = await buscar(c);
  await quitar(c.env.DB, b.id, param(c, 'orden')).run();
  return reply<'deletePlanBorradoresByIdOrdenesByOrden'>(c, { ok: true });
});

/** Todo o nada: si una sola orden ha cambiado mientras tanto, no se mueve ninguna y se dice cuál. */
borradores.post('/:id/publicar', async (c) => {
  const borrador = await buscar(c);
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const hoy = new Date().toISOString().slice(0, 10);
  const [plan, cambios] = await Promise.all([semanaDe(c, borrador.lunes), leerCambios(db, 's.id = ?', borrador.id)]);
  if (!cambios.length) fail(409, 'En este borrador no se ha movido nada');
  const viejos = cambios.filter((x) => viejo(plan, x)).map((x) => x.orden_id);
  if (viejos.length)
    fail(
      409,
      `Otra persona ha movido o acabado ${enumerar(viejos)} mientras tanto. Revísalo antes de llevarlo al plan`,
    );
  const orden = new Map(plan.ordenes.map((o) => [o.id, o]));
  const nuevas = cambios.filter((x) => x.persona_id !== null && x.persona_id !== x.de_persona_id);
  // Puede haberse ido o haberle caducado algo desde que se preparó el borrador.
  const falta = await lectorDeFaltas(
    db,
    [...new Set(nuevas.map((x) => orden.get(x.orden_id)!.activo_id))],
    [...new Set(nuevas.map((x) => x.persona_id!))],
    hoy,
  );
  const sinPoder = nuevas
    .filter(
      (x) =>
        !plan.personas.some((p) => p.id === x.persona_id) ||
        falta(orden.get(x.orden_id)!.activo_id, x.persona_id!).length > 0,
    )
    .map((x) => x.orden_id);
  if (sinPoder.length) fail(409, `Quien haría ${enumerar(sinPoder)} ya no puede: elige a otra persona`);
  const motivo = leerMotivo(await readOpBody<'postPlanBorradoresByIdPublicar'>(c));
  await exigirMotivo(
    db,
    org,
    cambios.flatMap((x) => [x.de_fecha, x.fecha]),
    motivo.motivo,
  );
  const filas = JSON.stringify(
    cambios.map((x) => ({
      ...{ id: x.orden_id, fecha: x.fecha, persona: x.persona_id },
      ...{ de_fecha: x.de_fecha, de_persona: x.de_persona_id },
    })),
  );
  const afectadas = [...new Set(cambios.flatMap((x) => [x.persona_id, x.de_persona_id]))].filter((p) => p !== null);
  const dma = borrador.lunes.split('-').reverse().join('/');
  await db.batch([
    exigir(db, '(SELECT publicado FROM plan_borradores WHERE id = ?) IS NULL', borrador.id),
    exigir(
      db,
      `(SELECT COUNT(*) FROM json_each(?) v JOIN ordenes o ON o.id = v.value ->> 'id'
        WHERE o.fecha_programada IS v.value ->> 'de_fecha' AND o.asignado_id IS v.value ->> 'de_persona'
          AND o.estado IN ('pendiente', 'asignada', 'en_curso', 'en_espera')) = ?`,
      filas,
      cambios.length,
    ),
    db
      .prepare(
        `INSERT INTO ordenes_historial (orden_id, usuario_id, de, a, comentario)
         SELECT o.id, ?, o.estado, CASE o.estado WHEN 'pendiente' THEN 'asignada' ELSE 'pendiente' END,
           CASE o.estado WHEN 'pendiente' THEN 'Asignada desde el plan' ELSE 'Sin asignar desde el plan' END
         FROM json_each(?) v JOIN ordenes o ON o.id = v.value ->> 'id'
         WHERE (o.estado = 'pendiente' AND v.value ->> 'persona' IS NOT NULL)
           OR (o.estado = 'asignada' AND v.value ->> 'persona' IS NULL)`,
      )
      .bind(u.id, filas),
    db
      .prepare(
        `INSERT INTO orden_fechas (orden_id, de, a, de_persona_id, a_persona_id, motivo, nota, usuario_id)
         SELECT value ->> 'id', value ->> 'de_fecha', value ->> 'fecha', value ->> 'de_persona', value ->> 'persona', ?, ?, ?
         FROM json_each(?)`,
      )
      .bind(motivo.motivo || null, motivo.nota, u.id, filas),
    db
      .prepare(
        `UPDATE ordenes SET fecha_programada = v.value ->> 'fecha', asignado_id = v.value ->> 'persona',
           estado = CASE WHEN estado = 'pendiente' AND v.value ->> 'persona' IS NOT NULL THEN 'asignada'
             WHEN estado = 'asignada' AND v.value ->> 'persona' IS NULL THEN 'pendiente' ELSE estado END
         FROM json_each(?) v WHERE ordenes.id = v.value ->> 'id'`,
      )
      .bind(filas),
    db
      .prepare("UPDATE plan_borradores SET publicado = datetime('now'), publicado_por = ? WHERE id = ?")
      .bind(u.id, borrador.id),
    ...sentenciasNotificar(db, {
      para: afectadas,
      organizacion: org,
      tipo: 'asignada',
      texto: `Ha cambiado tu trabajo de la semana del ${dma}: mira tus órdenes`,
      enlace: '/ordenes',
      salvo: u.id,
    }),
    auditar(c, {
      ...{ organizacion_id: org, accion: 'plan.publicar_borrador', modulo: 'plan', objeto: `semana:${borrador.lunes}` },
      ...{ detalle: `«${borrador.nombre}»: ${cambios.length} órdenes`, motivo: motivo.nota },
    }),
  ]);
  return reply<'postPlanBorradoresByIdPublicar'>(c, { ordenes: cambios.length });
});

const enumerar = (ids: readonly number[]) =>
  ids.length === 1 ? `la orden ${ids[0]}` : `las órdenes ${ids.join(', ')}`;
