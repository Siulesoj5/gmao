import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, requirePermiso } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate, optionalText, param } from '../../../shared/http.ts';
import { camposActivo, horasDeUso } from '../domain/reglas.ts';
import { activoPorCodigo, buscarActivo, claseExiste, codigoLibre, listarActivos } from './d1-repo.ts';

/** Máquinas e instalaciones, y el registro de su uso. Se monta en /api/activos. */
export const activos = new Hono<AppEnv>();
activos.use('*', conPermiso('activos.ver'));

activos.get('/', async (c) => reply<'getActivos'>(c, await listarActivos(c.env.DB)));

/** Lo que abre la etiqueta QR de la máquina: el activo por su código. */
activos.get('/codigo/:codigo', async (c) =>
  reply<'getActivosCodigoByCodigo'>(c, await activoPorCodigo(c.env.DB, c.req.param('codigo'))),
);

activos.get('/:id', async (c) => reply<'getActivosById'>(c, await buscarActivo(c.env.DB, param(c))));

activos.post('/', async (c) => {
  requirePermiso(c, 'activos.editar');
  const f = camposActivo(await readOpBody<'postActivos'>(c));
  await codigoLibre(c.env.DB, f.codigo);
  await claseExiste(c.env.DB, f.clase_id);
  const fila = await c.env.DB.prepare(
    `INSERT INTO activos (codigo, nombre, clase_id, fabricante, modelo, anio, ubicacion, criticidad, estado, notas)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
  )
    .bind(f.codigo, f.nombre, f.clase_id, f.fabricante, f.modelo, f.anio, f.ubicacion, f.criticidad, f.estado, f.notas)
    .first<{ id: number }>();
  return reply<'postActivos'>(c, { id: fila!.id }, 201);
});

activos.put('/:id', async (c) => {
  requirePermiso(c, 'activos.editar');
  const id = param(c);
  const f = camposActivo(await readOpBody<'putActivosById'>(c));
  await codigoLibre(c.env.DB, f.codigo, id);
  await claseExiste(c.env.DB, f.clase_id);
  const r = await c.env.DB.prepare(
    `UPDATE activos SET codigo = ?, nombre = ?, clase_id = ?, fabricante = ?, modelo = ?, anio = ?, ubicacion = ?,
       criticidad = ?, estado = ?, notas = ? WHERE id = ?`,
  )
    .bind(
      f.codigo,
      f.nombre,
      f.clase_id,
      f.fabricante,
      f.modelo,
      f.anio,
      f.ubicacion,
      f.criticidad,
      f.estado,
      f.notas,
      id,
    )
    .run();
  if (!r.meta.changes) fail(404, 'Ese activo no existe');
  return reply<'putActivosById'>(c, { ok: true });
});

/** Apunta horas de funcionamiento (y la práctica o el trabajo hecho). Suma al contador de horas del activo. */
activos.post('/:id/uso', async (c) => {
  requirePermiso(c, 'uso.registrar');
  const id = param(c);
  await buscarActivo(c.env.DB, id);
  const b = await readOpBody<'postActivosByIdUso'>(c);
  const horas = horasDeUso(b.horas);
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
