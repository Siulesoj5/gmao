import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos, orgDe } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate, optionalId, optionalText, param } from '../../../shared/http.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { borradores } from './borradores.ts';
import { carga } from './carga.ts';
import { leerPlan } from './leer.ts';
import { semana } from './semana.ts';

/**
 * Plan semanal de quien planifica: las personas con las horas que se puede contar con ellas, las órdenes abiertas (programadas en el periodo o
 * sin programar) y las ventanas de parada de producción. Se monta en /api/plan.
 */
export const plan = new Hono<AppEnv>();
plan.use('*', conPermiso('ordenes.planificar'));

plan.route('/semana', semana);
plan.route('/borradores', borradores);

plan.get('/', async (c) => {
  const hoy = new Date().toISOString().slice(0, 10);
  const desde = isoDate(c.req.query('desde')) ?? hoy;
  const hasta = isoDate(c.req.query('hasta')) ?? sumarDias(desde, 6);
  if (hasta < desde) fail(400, 'El final va antes que el principio');
  return reply<'getPlan'>(c, await leerPlan(c.env.DB, c.get('user'), desde, hasta));
});

/** El trabajo que viene, por días, semanas o meses, frente a las horas del equipo. */
plan.get('/carga', carga);

plan.post('/ventanas', async (c) => {
  const b = await readOpBody<'postPlanVentanas'>(c);
  const desde = isoDate(b.desde) ?? fail(400, 'Falta el principio de la ventana');
  const hasta = isoDate(b.hasta) ?? fail(400, 'Falta el final de la ventana');
  if (hasta < desde) fail(400, 'El final va antes que el principio');
  const activo = optionalId(b.activo_id, 'Máquina');
  const u = c.get('user');
  if (
    activo !== null &&
    !(await c.env.DB.prepare(`SELECT 1 FROM activos a WHERE a.id = ? AND ${filtroActivos(u)}`)
      .bind(activo)
      .first())
  )
    fail(400, 'Esa máquina no existe');
  const fila = await c.env.DB.prepare(
    'INSERT INTO ventanas_parada (activo_id, desde, hasta, motivo, organizacion_id) VALUES (?, ?, ?, ?, ?) RETURNING id',
  )
    .bind(activo, desde, hasta, optionalText(b.motivo, 200), orgDe(u))
    .first<{ id: number }>();
  return reply<'postPlanVentanas'>(c, { id: fila!.id }, 201);
});

plan.delete('/ventanas/:id', async (c) => {
  const r = await c.env.DB.prepare(
    'DELETE FROM ventanas_parada WHERE id = ? AND organizacion_id = ? AND parada_id IS NULL',
  )
    .bind(param(c), orgDe(c.get('user')))
    .run();
  if (!r.meta.changes) fail(404, 'Esa ventana no existe');
  return reply<'deletePlanVentanasById'>(c, { ok: true });
});
