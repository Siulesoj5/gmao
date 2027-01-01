import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, requireCatalogoComun, requirePermiso } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { codigoMaestro, flag, oneOf, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { comprobarEspecialidad, elegirUnidad, leerUnidades } from '../../maestros/infra/http.ts';

/**
 * Gamas de mantenimiento: el procedimiento de un trabajo preventivo, con su checklist (tareas que se marcan o miden),
 * el tiempo estimado y los repuestos que lleva. Un plan apunta a una gama; cada orden que genera copia sus tareas y
 * reserva sus repuestos. Se monta en /api/gamas.
 */
export const gamas = new Hono<AppEnv>();
gamas.use('*', conPermiso('preventivo.ver'));

gamas.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT g.id, g.codigo, g.nombre, g.descripcion, g.horas_estimadas, g.especialidad, g.activo,
       (SELECT COUNT(*) FROM gama_tareas t WHERE t.gama_id = g.id) AS tareas,
       (SELECT COUNT(*) FROM gama_repuestos r WHERE r.gama_id = g.id) AS repuestos,
       (SELECT COUNT(*) FROM planes p WHERE p.gama_id = g.id) AS planes
     FROM gamas g ORDER BY g.activo DESC, g.codigo`,
  ).all<{
    id: number;
    codigo: string;
    nombre: string;
    descripcion: string;
    horas_estimadas: number | null;
    especialidad: string;
    activo: 0 | 1;
    tareas: number;
    repuestos: number;
    planes: number;
  }>();
  return reply<'getGamas'>(c, results);
});

gamas.get('/:id', async (c) => {
  const db = c.env.DB;
  const id = param(c);
  const g = await db
    .prepare('SELECT id, codigo, nombre, descripcion, horas_estimadas, especialidad, activo FROM gamas WHERE id = ?')
    .bind(id)
    .first<{
      id: number;
      codigo: string;
      nombre: string;
      descripcion: string;
      horas_estimadas: number | null;
      especialidad: string;
      activo: 0 | 1;
    }>();
  if (!g) fail(404, 'Esa gama no existe');
  const [tareas, repuestos] = await Promise.all([
    db
      .prepare(
        'SELECT texto, tipo, unidad, minimo, maximo, exige_aparato FROM gama_tareas WHERE gama_id = ? ORDER BY posicion',
      )
      .bind(id)
      .all<{
        texto: string;
        tipo: 'check' | 'medida';
        unidad: string;
        minimo: number | null;
        maximo: number | null;
        exige_aparato: 0 | 1;
      }>(),
    db
      .prepare(
        `SELECT x.repuesto_id, r.codigo, r.descripcion, r.unidad, x.cantidad FROM gama_repuestos x
         JOIN repuestos r ON r.id = x.repuesto_id WHERE x.gama_id = ? ORDER BY r.codigo`,
      )
      .bind(id)
      .all<{ repuesto_id: number; codigo: string; descripcion: string; unidad: string; cantidad: number }>(),
  ]);
  return reply<'getGamasById'>(c, { ...g, tareas: tareas.results, repuestos: repuestos.results });
});

/** `unidades` y `especialidad`: las que ya tenía la gama, que se respetan aunque ya no se ofrezcan en su tabla. */
async function leerGama(
  db: D1Database,
  b: Record<string, unknown>,
  unidades: readonly string[] = [],
  especialidad?: string,
) {
  const tareas = (Array.isArray(b.tareas) ? b.tareas : []).map((t: Record<string, unknown>, i: number) => {
    const tipo = oneOf(t.tipo ?? 'check', ['check', 'medida'] as const, `Tipo de la tarea ${i + 1}`);
    const minimo = optionalNumber(t.minimo, `Mínimo de la tarea ${i + 1}`, -1e9, 1e9);
    const maximo = optionalNumber(t.maximo, `Máximo de la tarea ${i + 1}`, -1e9, 1e9);
    if (minimo !== null && maximo !== null && minimo > maximo)
      fail(400, `En la tarea ${i + 1}, el mínimo pasa del máximo`);
    return {
      texto: text(t.texto, `el texto de la tarea ${i + 1}`, 300),
      tipo,
      unidad: tipo === 'medida' ? optionalText(t.unidad, 20) : '',
      minimo: tipo === 'medida' ? minimo : null,
      maximo: tipo === 'medida' ? maximo : null,
      exige_aparato: tipo === 'medida' ? flag(t.exige_aparato, false) : 0,
    };
  });
  const sin = tareas.findIndex((t) => t.exige_aparato && !t.unidad);
  if (sin >= 0) fail(400, `Para pedir el aparato en la tarea ${sin + 1}, di en qué unidad se mide`);
  if (tareas.length > 100) fail(400, 'Como mucho, 100 tareas por gama');
  if (tareas.some((t) => t.unidad)) {
    const lista = await leerUnidades(db);
    for (const t of tareas) t.unidad = elegirUnidad(lista, t.unidad, unidades);
  }
  const repuestos = (Array.isArray(b.repuestos) ? b.repuestos : []).map((r: Record<string, unknown>) => ({
    repuesto_id: Number(r.repuesto_id),
    cantidad: optionalNumber(r.cantidad, 'Cantidad del repuesto', 0.001, 100_000) ?? 1,
  }));
  for (const r of repuestos) {
    if (!(await db.prepare('SELECT 1 FROM repuestos WHERE id = ?').bind(r.repuesto_id).first()))
      fail(400, 'Uno de los repuestos no existe');
  }
  if (new Set(repuestos.map((r) => r.repuesto_id)).size !== repuestos.length) fail(400, 'Hay un repuesto repetido');
  return {
    codigo: codigoMaestro(b.codigo, 20),
    nombre: text(b.nombre, 'el nombre', 160),
    descripcion: optionalText(b.descripcion, 4000),
    horas_estimadas: optionalNumber(b.horas_estimadas, 'Horas estimadas', 0, 1000),
    especialidad: await comprobarEspecialidad(db, b.especialidad, especialidad),
    activo: flag(b.activo, true),
    tareas,
    repuestos,
  };
}

function sentenciasDetalle(db: D1Database, id: number, g: Awaited<ReturnType<typeof leerGama>>) {
  return [
    db.prepare('DELETE FROM gama_tareas WHERE gama_id = ?').bind(id),
    db.prepare('DELETE FROM gama_repuestos WHERE gama_id = ?').bind(id),
    ...g.tareas.map((t, i) =>
      db
        .prepare(
          `INSERT INTO gama_tareas (gama_id, posicion, texto, tipo, unidad, minimo, maximo, exige_aparato)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(id, i + 1, t.texto, t.tipo, t.unidad, t.minimo, t.maximo, t.exige_aparato),
    ),
    ...g.repuestos.map((r) =>
      db
        .prepare('INSERT INTO gama_repuestos (gama_id, repuesto_id, cantidad) VALUES (?, ?, ?)')
        .bind(id, r.repuesto_id, r.cantidad),
    ),
  ];
}

gamas.post('/', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  requireCatalogoComun(c);
  const db = c.env.DB;
  const g = await leerGama(db, await readOpBody<'postGamas'>(c));
  if (await db.prepare('SELECT 1 FROM gamas WHERE codigo = ?').bind(g.codigo).first())
    fail(409, `Ya hay una gama con el código ${g.codigo}`);
  const fila = await db
    .prepare(
      `INSERT INTO gamas (codigo, nombre, descripcion, horas_estimadas, especialidad, activo)
       VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(g.codigo, g.nombre, g.descripcion, g.horas_estimadas, g.especialidad, g.activo)
    .first<{ id: number }>();
  await db.batch(sentenciasDetalle(db, fila!.id, g));
  return reply<'postGamas'>(c, { id: fila!.id }, 201);
});

/** Cambiar una gama: sus tareas y repuestos se sustituyen. Las órdenes ya creadas guardan las suyas. */
gamas.put('/:id', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  requireCatalogoComun(c);
  const db = c.env.DB;
  const id = param(c);
  const { results: anteriores } = await db
    .prepare('SELECT DISTINCT unidad FROM gama_tareas WHERE gama_id = ?')
    .bind(id)
    .all<{ unidad: string }>();
  const antes = await db
    .prepare('SELECT especialidad FROM gamas WHERE id = ?')
    .bind(id)
    .first<{ especialidad: string }>();
  if (!antes) fail(404, 'Esa gama no existe');
  const g = await leerGama(
    db,
    await readOpBody<'putGamasById'>(c),
    anteriores.map((t) => t.unidad),
    antes.especialidad,
  );
  if (await db.prepare('SELECT 1 FROM gamas WHERE codigo = ? AND id <> ?').bind(g.codigo, id).first())
    fail(409, `Ya hay una gama con el código ${g.codigo}`);
  const r = await db
    .prepare(
      'UPDATE gamas SET codigo = ?, nombre = ?, descripcion = ?, horas_estimadas = ?, especialidad = ?, activo = ? WHERE id = ?',
    )
    .bind(g.codigo, g.nombre, g.descripcion, g.horas_estimadas, g.especialidad, g.activo, id)
    .run();
  if (!r.meta.changes) fail(404, 'Esa gama no existe');
  await db.batch(sentenciasDetalle(db, id, g));
  return reply<'putGamasById'>(c, { ok: true });
});
