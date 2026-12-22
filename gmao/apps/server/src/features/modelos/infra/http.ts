import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos, requireCatalogoComun, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { param } from '../../../shared/http.ts';
import { claseExiste } from '../../activos/infra/d1-repo.ts';
import { comprobarEspecialidad } from '../../maestros/infra/http.ts';
import { comprobarGama } from '../../ordenes/infra/crear.ts';
import { camposModelo, COLUMNAS_MODELO, planesModelo, repuestosModelo } from '../domain/reglas.ts';

/**
 * Modelos de máquina: lo que comparten las máquinas iguales (fabricante, clase, datos técnicos, repuestos y planes).
 * Es un catálogo común a toda la instalación. Se monta en /api/modelos.
 */
export const modelos = new Hono<AppEnv>();
modelos.use('*', conPermiso('activos.ver'));

type Modelo = OpResponse<'getModelos'>[number];

const consulta = (maquinas: string) =>
  `SELECT m.id, ${COLUMNAS_MODELO.map((k) => `m.${k}`).join(', ')}, cl.nombre AS clase,
     (SELECT COUNT(*) FROM activos a WHERE a.modelo_id = m.id AND ${maquinas}) AS maquinas
   FROM modelos_maquina m JOIN tax_clases cl ON cl.id = m.clase_id`;

modelos.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    `${consulta(filtroActivos(c.get('user')))} ORDER BY lower(m.fabricante), lower(m.nombre)`,
  ).all<Modelo>();
  return reply<'getModelos'>(c, results);
});

modelos.get('/:id', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const id = param(c);
  const m =
    (await db
      .prepare(`${consulta(filtroActivos(u))} WHERE m.id = ?`)
      .bind(id)
      .first<Modelo>()) ?? fail(404, 'Ese modelo no existe');
  type Detalle = OpResponse<'getModelosById'>;
  const verRepuestos = u.modulos.almacen && tiene(u, 'almacen.ver');
  const verPlanes = u.modulos.preventivo && tiene(u, 'preventivo.ver');
  const [repuestos, planes] = await Promise.all([
    verRepuestos
      ? db
          .prepare(
            `SELECT x.repuesto_id, r.codigo, r.descripcion, r.unidad, x.cantidad FROM modelo_repuestos x
             JOIN repuestos r ON r.id = x.repuesto_id WHERE x.modelo_id = ? ORDER BY r.codigo`,
          )
          .bind(id)
          .all<NonNullable<Detalle['repuestos']>[number]>()
      : null,
    verPlanes
      ? db
          .prepare(
            `SELECT x.titulo, x.instrucciones, x.especialidad, x.frecuencia_tipo, x.frecuencia_valor, x.gama_id,
               g.nombre AS gama
             FROM modelo_planes x LEFT JOIN gamas g ON g.id = x.gama_id WHERE x.modelo_id = ? ORDER BY x.id`,
          )
          .bind(id)
          .all<NonNullable<Detalle['planes']>[number]>()
      : null,
  ]);
  return reply<'getModelosById'>(c, {
    ...m,
    repuestos: repuestos?.results ?? null,
    planes: planes?.results ?? null,
  });
});

/** Comprueba lo que llega contra la base de datos. `id`: el modelo que se cambia (0 si es nuevo). */
async function leer(db: D1Database, b: Record<string, unknown>, id = 0) {
  const f = camposModelo(b);
  await claseExiste(db, f.clase_id);
  const igual = await db
    .prepare(
      'SELECT 1 FROM modelos_maquina WHERE lower(fabricante) = lower(?) AND lower(nombre) = lower(?) AND id != ?',
    )
    .bind(f.fabricante, f.nombre, id)
    .first();
  if (igual) fail(409, `Ya está el modelo ${f.nombre} de ${f.fabricante}`);
  const repuestos = repuestosModelo(b.repuestos);
  if (repuestos?.length) {
    const { results } = await db.prepare('SELECT id FROM repuestos').all<{ id: number }>();
    const hay = new Set(results.map((r) => r.id));
    if (repuestos.some((r) => !hay.has(r.repuesto_id))) fail(400, 'Ese repuesto no existe');
  }
  const planes = planesModelo(b.planes);
  // Lo que ya tenía el modelo se respeta aunque se haya dado de baja.
  const { results: antes } = await db
    .prepare('SELECT titulo, especialidad, gama_id FROM modelo_planes WHERE modelo_id = ?')
    .bind(id)
    .all<{ titulo: string; especialidad: string; gama_id: number | null }>();
  const conEspecialidad = [];
  for (const p of planes ?? []) {
    const viejo = antes.find((x) => x.titulo.toLowerCase() === p.titulo.toLowerCase());
    await comprobarGama(db, p.gama_id, viejo?.gama_id);
    conEspecialidad.push({ ...p, especialidad: await comprobarEspecialidad(db, p.especialidad, viejo?.especialidad) });
  }
  return { f, repuestos, planes: planes && conEspecialidad };
}

/** Las sentencias que dejan los repuestos y los planes del modelo como llegan (lo que no llega no se toca). */
function sentenciasDetalle(db: D1Database, id: number, x: Awaited<ReturnType<typeof leer>>): D1PreparedStatement[] {
  return [
    ...(x.repuestos
      ? [
          db.prepare('DELETE FROM modelo_repuestos WHERE modelo_id = ?').bind(id),
          ...x.repuestos.map((r) =>
            db
              .prepare('INSERT INTO modelo_repuestos (modelo_id, repuesto_id, cantidad) VALUES (?, ?, ?)')
              .bind(id, r.repuesto_id, r.cantidad),
          ),
        ]
      : []),
    ...(x.planes
      ? [
          db.prepare('DELETE FROM modelo_planes WHERE modelo_id = ?').bind(id),
          ...x.planes.map((p) =>
            db
              .prepare(
                `INSERT INTO modelo_planes (modelo_id, titulo, instrucciones, especialidad, frecuencia_tipo,
                   frecuencia_valor, gama_id) VALUES (?, ?, ?, ?, ?, ?, ?)`,
              )
              .bind(id, p.titulo, p.instrucciones, p.especialidad, p.frecuencia_tipo, p.frecuencia_valor, p.gama_id),
          ),
        ]
      : []),
  ];
}

/** Añadir un modelo. Las máquinas de la organización que ya lo tenían escrito a mano quedan unidas a él. */
modelos.post('/', async (c) => {
  requirePermiso(c, 'activos.editar');
  requireCatalogoComun(c);
  const db = c.env.DB;
  const x = await leer(db, await readOpBody<'postModelos'>(c));
  const fila = await db
    .prepare(
      `INSERT INTO modelos_maquina (${COLUMNAS_MODELO.join(', ')})
       VALUES (${COLUMNAS_MODELO.map(() => '?').join(', ')}) RETURNING id`,
    )
    .bind(...COLUMNAS_MODELO.map((k) => x.f[k]))
    .first<{ id: number }>();
  const id = fila!.id;
  await db.batch([
    ...sentenciasDetalle(db, id, x),
    db
      .prepare(
        `UPDATE activos AS a SET modelo_id = ?, fabricante = ?, modelo = ?
         WHERE a.modelo_id IS NULL AND lower(trim(a.fabricante)) = lower(?) AND lower(trim(a.modelo)) = lower(?)
           AND ${filtroActivos(c.get('user'))}`,
      )
      .bind(id, x.f.fabricante, x.f.nombre, x.f.fabricante, x.f.nombre),
  ]);
  return reply<'postModelos'>(c, { id }, 201);
});

/** Cambiar un modelo. El fabricante y el nombre se cambian también en sus máquinas; los planes y repuestos, no. */
modelos.put('/:id', async (c) => {
  requirePermiso(c, 'activos.editar');
  requireCatalogoComun(c);
  const db = c.env.DB;
  const id = param(c);
  if (!(await db.prepare('SELECT 1 FROM modelos_maquina WHERE id = ?').bind(id).first()))
    fail(404, 'Ese modelo no existe');
  const x = await leer(db, await readOpBody<'putModelosById'>(c), id);
  await db.batch([
    db
      .prepare(`UPDATE modelos_maquina SET ${COLUMNAS_MODELO.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`)
      .bind(...COLUMNAS_MODELO.map((k) => x.f[k]), id),
    db
      .prepare('UPDATE activos SET fabricante = ?, modelo = ? WHERE modelo_id = ?')
      .bind(x.f.fabricante, x.f.nombre, id),
    ...sentenciasDetalle(db, id, x),
  ]);
  return reply<'putModelosById'>(c, { ok: true });
});

modelos.delete('/:id', async (c) => {
  requirePermiso(c, 'activos.editar');
  requireCatalogoComun(c);
  const id = param(c);
  if (await c.env.DB.prepare('SELECT 1 FROM activos WHERE modelo_id = ?').bind(id).first())
    fail(409, 'Hay máquinas de ese modelo: dalo de baja en lugar de borrarlo');
  const r = await c.env.DB.prepare('DELETE FROM modelos_maquina WHERE id = ?').bind(id).run();
  if (!r.meta.changes) fail(404, 'Ese modelo no existe');
  return reply<'deleteModelosById'>(c, { ok: true });
});
