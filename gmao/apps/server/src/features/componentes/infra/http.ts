import { Hono } from 'hono';
import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { param } from '../../../shared/http.ts';
import { buscarActivo } from '../../activos/infra/d1-repo.ts';
import { comprobarElemento } from '../../preventivo/infra/puntos.ts';
import { camposComponente, camposDesmontaje, comprobarContador } from '../domain/vida.ts';
import { buscarComponente, componentesDe, horasEnFecha } from './d1-repo.ts';

/**
 * Componentes montados en cada máquina: qué pieza lleva, cuándo se montó y con cuántas horas, y cuándo y por qué se
 * quitó. Con eso se sabe cuánto dura cada pieza. Se monta en /api/componentes.
 */
export const componentes = new Hono<AppEnv>();
componentes.use('*', conPermiso('activos.ver'));

/** Montar y quitar piezas lo hace quien lleva las máquinas o quien trabaja en ellas. */
function puedeCambiar(c: Context<AppEnv>): void {
  if (!tiene(c.get('user'), 'activos.editar')) requirePermiso(c, 'ordenes.ejecutar');
}

componentes.get('/', async (c) => {
  const id = Number(c.req.query('activo_id')) || fail(400, 'Falta la máquina');
  const a = await buscarActivo(c.env.DB, id, c.get('user'));
  return reply<'getComponentes'>(c, await componentesDe(c.env.DB, a.id));
});

async function comprobar(db: D1Database, f: ReturnType<typeof camposComponente>, activoId: number, elemento = 0) {
  // El elemento que ya tenía se respeta aunque la máquina haya cambiado de clase.
  if (f.elemento_id !== elemento) await comprobarElemento(db, f.elemento_id, activoId);
  if (f.repuesto_id !== null && !(await db.prepare('SELECT 1 FROM repuestos WHERE id = ?').bind(f.repuesto_id).first()))
    fail(400, 'Ese repuesto no existe');
}

/** Apuntar una pieza montada. Sin las horas, se calculan con el uso apuntado hasta ese día. */
componentes.post('/', async (c) => {
  puedeCambiar(c);
  const db = c.env.DB;
  const b = await readOpBody<'postComponentes'>(c);
  const a = await buscarActivo(db, Number(b.activo_id) || fail(400, 'Falta la máquina'), c.get('user'));
  const f = camposComponente(b);
  await comprobar(db, f, a.id);
  const horas = f.horas_montaje ?? (await horasEnFecha(db, a.id, f.montado));
  comprobarContador(horas, null, a.horas_uso);
  const fila = await db
    .prepare(
      `INSERT INTO componentes (activo_id, elemento_id, repuesto_id, nombre, numero_serie, montado, horas_montaje,
         horas_previas, notas, creado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(
      a.id,
      f.elemento_id,
      f.repuesto_id,
      f.nombre,
      f.numero_serie,
      f.montado,
      horas,
      f.horas_previas,
      f.notas,
      c.get('user').id,
    )
    .first<{ id: number }>();
  return reply<'postComponentes'>(c, { id: fila!.id }, 201);
});

/** Corregir los datos del montaje. */
componentes.put('/:id', async (c) => {
  puedeCambiar(c);
  const db = c.env.DB;
  const x = await buscarComponente(db, param(c), c.get('user'));
  const f = camposComponente(await readOpBody<'putComponentesById'>(c));
  await comprobar(db, f, x.activo_id, x.elemento_id ?? 0);
  if (x.desmontado && f.montado > x.desmontado) fail(400, 'No se puede montar después de haberlo quitado');
  const horas =
    f.horas_montaje ?? (f.montado === x.montado ? x.horas_montaje : await horasEnFecha(db, x.activo_id, f.montado));
  comprobarContador(horas, x.horas_desmontaje, x.horas_uso);
  await db
    .prepare(
      `UPDATE componentes SET elemento_id = ?, repuesto_id = ?, nombre = ?, numero_serie = ?, montado = ?,
         horas_montaje = ?, horas_previas = ?, notas = ? WHERE id = ?`,
    )
    .bind(f.elemento_id, f.repuesto_id, f.nombre, f.numero_serie, f.montado, horas, f.horas_previas, f.notas, x.id)
    .run();
  return reply<'putComponentesById'>(c, { ok: true });
});

/** Quitar una pieza de la máquina: cuándo, con cuántas horas y por qué. */
componentes.post('/:id/desmontar', async (c) => {
  puedeCambiar(c);
  const db = c.env.DB;
  const x = await buscarComponente(db, param(c), c.get('user'));
  if (x.desmontado) fail(409, 'Esa pieza ya se quitó');
  const f = camposDesmontaje(await readOpBody<'postComponentesByIdDesmontar'>(c), x.montado);
  const horas = f.horas_desmontaje ?? Math.max(x.horas_montaje, await horasEnFecha(db, x.activo_id, f.desmontado));
  comprobarContador(x.horas_montaje, horas, x.horas_uso);
  await db
    .prepare(
      'UPDATE componentes SET desmontado = ?, horas_desmontaje = ?, motivo = ? WHERE id = ? AND desmontado IS NULL',
    )
    .bind(f.desmontado, horas, f.motivo, x.id)
    .run();
  return reply<'postComponentesByIdDesmontar'>(c, { ok: true });
});

/** Borrar uno apuntado por error. Los que ha montado o quitado una orden son su historial y no se borran. */
componentes.delete('/:id', async (c) => {
  requirePermiso(c, 'activos.editar');
  const x = await buscarComponente(c.env.DB, param(c), c.get('user'));
  if (x.orden_montaje_id !== null || x.orden_desmontaje_id !== null)
    fail(409, 'Lo apuntó una orden de trabajo: no se borra');
  await c.env.DB.prepare('DELETE FROM componentes WHERE id = ?').bind(x.id).run();
  return reply<'deleteComponentesById'>(c, { ok: true });
});
