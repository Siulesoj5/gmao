import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, requirePermiso } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate, optionalText, param } from '../../../shared/http.ts';
import { comprobarProveedor } from '../../proveedores/infra/http.ts';
import { camposActivo, COLUMNAS_ACTIVO, horasDesdeContador, horasDeUso } from '../domain/reglas.ts';
import { activoPorCodigo, buscarActivo, claseExiste, codigoLibre, listarActivos, ubicacionExiste } from './d1-repo.ts';

/** Máquinas e instalaciones, y el registro de su uso. Se monta en /api/activos. */
export const activos = new Hono<AppEnv>();
activos.use('*', conPermiso('activos.ver'));

activos.get('/', async (c) => reply<'getActivos'>(c, await listarActivos(c.env.DB)));

/** Lo que abre la etiqueta QR de la máquina: el activo por su código. */
activos.get('/codigo/:codigo', async (c) =>
  reply<'getActivosCodigoByCodigo'>(c, await activoPorCodigo(c.env.DB, c.req.param('codigo'))),
);

activos.get('/:id', async (c) => {
  const a = await buscarActivo(c.env.DB, param(c));
  const { results } = await c.env.DB.prepare(
    `SELECT r.codigo, r.nombre FROM activo_riesgos x JOIN riesgos r ON r.codigo = x.riesgo WHERE x.activo_id = ?
     ORDER BY r.nombre`,
  )
    .bind(a.id)
    .all<{ codigo: string; nombre: string }>();
  return reply<'getActivosById'>(c, { ...a, riesgos: results });
});

/**
 * Seguridad de la máquina: sus riesgos (tabla maestra), cómo se consigna (dejarla sin energía, bloqueada y
 * señalizada) y los EPI. Si tiene algo de esto, quien empieza una orden tiene que confirmarlo antes.
 */
activos.put('/:id/seguridad', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const a = await buscarActivo(db, param(c));
  const b = await readOpBody<'putActivosByIdSeguridad'>(c);
  const riesgos = [...new Set(Array.isArray(b.riesgos) ? b.riesgos.map(String) : [])];
  for (const r of riesgos) {
    if (!(await db.prepare('SELECT 1 FROM riesgos WHERE codigo = ?').bind(r).first()))
      fail(400, `El riesgo ${r} no existe`);
  }
  await db.batch([
    db
      .prepare('UPDATE activos SET consignacion = ?, epis = ? WHERE id = ?')
      .bind(optionalText(b.consignacion, 4000), optionalText(b.epis, 1000), a.id),
    db.prepare('DELETE FROM activo_riesgos WHERE activo_id = ?').bind(a.id),
    ...riesgos.map((r) => db.prepare('INSERT INTO activo_riesgos (activo_id, riesgo) VALUES (?, ?)').bind(a.id, r)),
  ]);
  return reply<'putActivosByIdSeguridad'>(c, { ok: true });
});

async function comprobar(db: D1Database, f: ReturnType<typeof camposActivo>, id = 0): Promise<void> {
  await codigoLibre(db, f.codigo, id);
  await claseExiste(db, f.clase_id);
  await ubicacionExiste(db, f.ubicacion_id);
  await comprobarProveedor(db, f.proveedor_id);
}

activos.post('/', async (c) => {
  requirePermiso(c, 'activos.editar');
  const f = camposActivo(await readOpBody<'postActivos'>(c));
  await comprobar(c.env.DB, f);
  const fila = await c.env.DB.prepare(
    `INSERT INTO activos (${COLUMNAS_ACTIVO.join(', ')}) VALUES (${COLUMNAS_ACTIVO.map(() => '?').join(', ')})
     RETURNING id`,
  )
    .bind(...COLUMNAS_ACTIVO.map((k) => f[k]))
    .first<{ id: number }>();
  return reply<'postActivos'>(c, { id: fila!.id }, 201);
});

activos.put('/:id', async (c) => {
  requirePermiso(c, 'activos.editar');
  const id = param(c);
  const f = camposActivo(await readOpBody<'putActivosById'>(c));
  await comprobar(c.env.DB, f, id);
  const r = await c.env.DB.prepare(
    `UPDATE activos SET ${COLUMNAS_ACTIVO.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`,
  )
    .bind(...COLUMNAS_ACTIVO.map((k) => f[k]), id)
    .run();
  if (!r.meta.changes) fail(404, 'Ese activo no existe');
  return reply<'putActivosById'>(c, { ok: true });
});

/** Apunta horas de funcionamiento (y la práctica o el trabajo hecho). Suma al contador de horas del activo. */
activos.post('/:id/uso', async (c) => {
  requirePermiso(c, 'uso.registrar');
  const id = param(c);
  const activo = await buscarActivo(c.env.DB, id);
  const b = await readOpBody<'postActivosByIdUso'>(c);
  // O las horas de esta sesión, o lo que marca el contador de horas de la máquina.
  const horas =
    b.lectura_contador !== undefined && b.lectura_contador !== null
      ? horasDesdeContador(b.lectura_contador, activo.horas_uso)
      : horasDeUso(b.horas);
  const fecha =
    b.fecha === undefined ? new Date().toISOString().slice(0, 10) : (isoDate(b.fecha) ?? fail(400, 'Fecha no válida'));
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO usos (activo_id, usuario_id, fecha, horas, trabajo) VALUES (?, ?, ?, ?, ?)').bind(
      id,
      c.get('user').id,
      fecha,
      horas,
      optionalText(b.trabajo, 200),
    ),
    c.env.DB.prepare('UPDATE activos SET horas_uso = horas_uso + ? WHERE id = ?').bind(horas, id),
  ]);
  return reply<'postActivosByIdUso'>(c, { ok: true }, 201);
});
