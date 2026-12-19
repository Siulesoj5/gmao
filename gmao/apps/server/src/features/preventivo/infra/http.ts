import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, requirePermiso } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { param } from '../../../shared/http.ts';
import { buscarActivo } from '../../activos/infra/d1-repo.ts';
import { camposPlan, type Frecuencia, proxima, vencido } from '../domain/vencimiento.ts';
import { comprobarEspecialidad } from '../../maestros/infra/http.ts';
import { generarCondicionales, generarPreventivas } from './generar.ts';

type Plan = OpResponse<'getPlanes'>[number];

const hoy = () => new Date().toISOString().slice(0, 10);

/** Planes de mantenimiento preventivo. Se monta en /api/planes. */
export const planes = new Hono<AppEnv>();
planes.use('*', conPermiso('preventivo.ver'));

planes.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT p.id, p.activo_id, a.codigo AS activo_codigo, a.nombre AS activo_nombre, p.titulo, p.instrucciones,
       p.especialidad, p.frecuencia_tipo, p.frecuencia_valor, p.ultima_fecha, p.ultimas_horas, p.activo, a.horas_uso
     FROM planes p JOIN activos a ON a.id = p.activo_id ORDER BY a.codigo, p.titulo`,
  ).all<Omit<Plan, 'proxima_fecha' | 'proximas_horas' | 'vencido'> & { frecuencia_tipo: Frecuencia }>();
  const d = hoy();
  return reply<'getPlanes'>(
    c,
    results.map((p) => {
      const n = proxima(p);
      return {
        ...p,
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
  const activo = await buscarActivo(c.env.DB, Number(b.activo_id) || fail(400, 'Elige la máquina'));
  const f = camposPlan(b);
  const especialidad = await comprobarEspecialidad(c.env.DB, b.especialidad);
  const fila = await c.env.DB.prepare(
    `INSERT INTO planes (activo_id, titulo, instrucciones, especialidad, frecuencia_tipo, frecuencia_valor,
       ultima_fecha, ultimas_horas, activo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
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
    )
    .first<{ id: number }>();
  return reply<'postPlanes'>(c, { id: fila!.id }, 201);
});

planes.put('/:id', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const b = await readOpBody<'putPlanesById'>(c);
  const f = camposPlan(b);
  const especialidad = await comprobarEspecialidad(c.env.DB, b.especialidad);
  const r = await c.env.DB.prepare(
    `UPDATE planes SET titulo = ?, instrucciones = ?, especialidad = ?, frecuencia_tipo = ?, frecuencia_valor = ?,
       ultima_fecha = COALESCE(?, ultima_fecha), ultimas_horas = COALESCE(?, ultimas_horas), activo = ? WHERE id = ?`,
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
      param(c),
    )
    .run();
  if (!r.meta.changes) fail(404, 'Ese plan no existe');
  return reply<'putPlanesById'>(c, { ok: true });
});

/**
 * «Generar ahora»: lo mismo que hace la tarea programada, sin esperar a la hora en punto. Crea las órdenes de los
 * planes sistemáticos que tocan y las condicionales y predictivas de los puntos de medida.
 */
planes.post('/generar', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const sistematicas = await generarPreventivas(c.env.DB, hoy());
  const condicionales = await generarCondicionales(c.env.DB, hoy());
  return reply<'postPlanesGenerar'>(c, { creadas: sistematicas + condicionales, sistematicas, condicionales });
});
