import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { param } from '../../../shared/http.ts';
import { buscarActivo } from '../../activos/infra/d1-repo.ts';
import { camposPlan, type Frecuencia, proxima, saltarVez, vencido } from '../domain/vencimiento.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { comprobarEspecialidad } from '../../maestros/infra/http.ts';
import { generarCondicionales, generarPreventivas } from './generar.ts';
import { comprobarGama } from '../../ordenes/infra/crear.ts';
import { comprobarProveedor } from '../../proveedores/infra/http.ts';
import { optionalId } from '../../../shared/http.ts';

/** Gama, inspección obligatoria y proveedor de un plan: existen y están en uso. */
async function extrasPlan(db: D1Database, b: Record<string, unknown>, gamaActual: number | null = null) {
  const gama_id = optionalId(b.gama_id, 'Gama');
  await comprobarGama(db, gama_id, gamaActual);
  const tipo = typeof b.tipo_inspeccion === 'string' && b.tipo_inspeccion ? b.tipo_inspeccion : null;
  if (tipo && !(await db.prepare('SELECT 1 FROM tipos_inspeccion WHERE codigo = ?').bind(tipo).first()))
    fail(400, 'Ese tipo de inspección no existe');
  const proveedor_id = optionalId(b.proveedor_id, 'Proveedor');
  await comprobarProveedor(db, proveedor_id);
  return { gama_id, tipo_inspeccion: tipo, proveedor_id };
}

type Plan = OpResponse<'getPlanes'>[number];

const hoy = () => new Date().toISOString().slice(0, 10);

/** Planes de mantenimiento preventivo. Se monta en /api/planes. */
export const planes = new Hono<AppEnv>();
planes.use('*', conPermiso('preventivo.ver'));

planes.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT p.id, p.activo_id, a.codigo AS activo_codigo, a.nombre AS activo_nombre, p.titulo, p.instrucciones,
       p.especialidad, p.frecuencia_tipo, p.frecuencia_valor, p.ultima_fecha, p.ultimas_horas, p.activo, a.horas_uso,
       p.gama_id, g.nombre AS gama, g.horas_estimadas, p.tipo_inspeccion, ti.nombre AS tipo_inspeccion_nombre,
       ti.normativa, p.proveedor_id, pr.nombre AS proveedor,
       (SELECT o.resultado_inspeccion FROM ordenes o WHERE o.plan_id = p.id AND o.estado IN ('terminada', 'cerrada')
         ORDER BY o.fin DESC LIMIT 1) AS ultimo_resultado,
       (SELECT o.id FROM ordenes o WHERE o.plan_id = p.id AND o.estado NOT IN ('cerrada', 'cancelada')
         ORDER BY o.id DESC LIMIT 1) AS orden_abierta,
       (SELECT group_concat(substr(o.fin, 1, 10)) FROM ordenes o WHERE o.plan_id = p.id
         AND o.estado IN ('terminada', 'cerrada') AND o.fin >= date('now', '-13 months')) AS hechas
     FROM planes p JOIN activos a ON a.id = p.activo_id LEFT JOIN gamas g ON g.id = p.gama_id
       LEFT JOIN tipos_inspeccion ti ON ti.codigo = p.tipo_inspeccion LEFT JOIN proveedores pr ON pr.id = p.proveedor_id
     WHERE ${filtroActivos(c.get('user'))}
     ORDER BY a.codigo, p.titulo`,
  ).all<
    Omit<Plan, 'proxima_fecha' | 'proximas_horas' | 'vencido' | 'hechas'> & {
      frecuencia_tipo: Frecuencia;
      hechas: string | null;
    }
  >();
  const d = hoy();
  return reply<'getPlanes'>(
    c,
    results.map((p) => {
      const n = proxima(p);
      return {
        ...p,
        hechas: p.hechas ? p.hechas.split(',').sort() : [],
        proxima_fecha: n.fecha,
        proximas_horas: n.horas,
        vencido: Boolean(p.activo) && vencido(p, p.horas_uso, d),
      };
    }),
  );
});

planes.post('/', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const b = await readOpBody<'postPlanes'>(c);
  const activo = await buscarActivo(c.env.DB, Number(b.activo_id) || fail(400, 'Elige la máquina'), c.get('user'));
  if (activo.estado === 'baja') fail(409, 'Esa máquina está de baja: no se le ponen planes');
  const f = camposPlan(b);
  const especialidad = await comprobarEspecialidad(c.env.DB, b.especialidad);
  const x = await extrasPlan(c.env.DB, b);
  const fila = await c.env.DB.prepare(
    `INSERT INTO planes (activo_id, titulo, instrucciones, especialidad, frecuencia_tipo, frecuencia_valor,
       ultima_fecha, ultimas_horas, activo, gama_id, tipo_inspeccion, proveedor_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
  )
    .bind(
      activo.id,
      f.titulo,
      f.instrucciones,
      especialidad,
      f.frecuencia_tipo,
      f.frecuencia_valor,
      f.ultima_fecha ?? hoy(),
      f.ultimas_horas ?? activo.horas_uso,
      f.activo ? 1 : 0,
      x.gama_id,
      x.tipo_inspeccion,
      x.proveedor_id,
    )
    .first<{ id: number }>();
  return reply<'postPlanes'>(c, { id: fila!.id }, 201);
});

planes.put('/:id', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const b = await readOpBody<'putPlanesById'>(c);
  const f = camposPlan(b);
  const p = await planVisible(c);
  const especialidad = await comprobarEspecialidad(c.env.DB, b.especialidad, p.especialidad);
  const x = await extrasPlan(c.env.DB, b, p.gama_id);
  const r = await c.env.DB.prepare(
    `UPDATE planes SET titulo = ?, instrucciones = ?, especialidad = ?, frecuencia_tipo = ?, frecuencia_valor = ?,
       ultima_fecha = COALESCE(?, ultima_fecha), ultimas_horas = COALESCE(?, ultimas_horas), activo = ?,
       gama_id = ?, tipo_inspeccion = ?, proveedor_id = ?
     WHERE id = ? AND activo_id IN (SELECT a.id FROM activos a WHERE ${filtroActivos(c.get('user'))})`,
  )
    .bind(
      f.titulo,
      f.instrucciones,
      especialidad,
      f.frecuencia_tipo,
      f.frecuencia_valor,
      f.ultima_fecha,
      f.ultimas_horas,
      f.activo ? 1 : 0,
      x.gama_id,
      x.tipo_inspeccion,
      x.proveedor_id,
      param(c),
    )
    .run();
  if (!r.meta.changes) fail(404, 'Ese plan no existe');
  return reply<'putPlanesById'>(c, { ok: true });
});

/** Un plan de los que ve la persona, con lo que hace falta para generar o saltar, o 404. */
async function planVisible(c: Context<AppEnv>) {
  const p = await c.env.DB.prepare(
    `SELECT p.id, p.titulo, p.activo, p.especialidad, p.gama_id, p.frecuencia_tipo, p.frecuencia_valor, p.ultima_fecha, p.ultimas_horas,
       (SELECT o.id FROM ordenes o WHERE o.plan_id = p.id AND o.estado NOT IN ('cerrada', 'cancelada') LIMIT 1) AS orden_abierta
     FROM planes p WHERE p.id = ? AND p.activo_id IN (SELECT a.id FROM activos a WHERE ${filtroActivos(c.get('user'))})`,
  )
    .bind(param(c))
    .first<{
      id: number;
      titulo: string;
      activo: number;
      especialidad: string;
      gama_id: number | null;
      frecuencia_tipo: Frecuencia;
      frecuencia_valor: number;
      ultima_fecha: string;
      ultimas_horas: number;
      orden_abierta: number | null;
    }>();
  return p ?? fail(404, 'Ese plan no existe');
}

/** «Generar la orden ahora»: la orden de este plan sin esperar a que toque (si está en uso y no tiene otra abierta). */
planes.post('/:id/orden', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const p = await planVisible(c);
  if (!p.activo) fail(409, 'El plan está parado: ponlo en uso primero');
  if (p.orden_abierta) fail(409, `Ya tiene abierta la orden ${p.orden_abierta}`);
  const creadas = await generarPreventivas(c.env.DB, hoy(), orgDe(c.get('user')), { plan: p.id, aunqueNoToque: true });
  if (!creadas) fail(409, 'No se ha podido crear: la máquina está de baja o la organización no está en uso');
  const o = await c.env.DB.prepare(
    "SELECT id FROM ordenes WHERE plan_id = ? AND estado NOT IN ('cerrada', 'cancelada') ORDER BY id DESC LIMIT 1",
  )
    .bind(p.id)
    .first<{ id: number }>();
  return reply<'postPlanesByIdOrden'>(c, { id: o!.id }, 201);
});

/**
 * «Saltar esta vez»: se da por hecha la próxima vez sin hacerla (ver `saltarVez`), y queda en la auditoría. No se
 * puede si el plan tiene una orden abierta: primero se termina o se cancela.
 */
planes.post('/:id/saltar', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const p = await planVisible(c);
  if (p.orden_abierta) fail(409, `Tiene abierta la orden ${p.orden_abierta}: termínala o cancélala antes`);
  const n = saltarVez(p);
  const antes = proxima(p);
  const despues = proxima({ ...p, ...n });
  const texto = (x: { fecha: string | null; horas: number | null }) => x.fecha ?? `${x.horas} h`;
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE planes SET ultima_fecha = ?, ultimas_horas = ? WHERE id = ?').bind(
      n.ultima_fecha,
      n.ultimas_horas,
      p.id,
    ),
    auditar(c, {
      accion: 'planes.saltar',
      modulo: 'preventivo',
      objeto: `plan:${p.id}`,
      detalle: `Saltada la vez de ${texto(antes)}: la próxima pasa a ${texto(despues)}`,
    }),
  ]);
  return reply<'postPlanesByIdSaltar'>(c, { proxima_fecha: despues.fecha, proximas_horas: despues.horas });
});

/**
 * «Generar ahora»: lo mismo que hace la tarea programada, sin esperar a la hora en punto. Crea las órdenes de los
 * planes sistemáticos que tocan y las condicionales y predictivas de los puntos de medida.
 */
planes.post('/generar', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const sistematicas = await generarPreventivas(c.env.DB, hoy(), orgDe(c.get('user')));
  const condicionales = await generarCondicionales(c.env.DB, hoy(), undefined, orgDe(c.get('user')));
  return reply<'postPlanesGenerar'>(c, { creadas: sistematicas + condicionales, sistematicas, condicionales });
});
