import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalDate, optionalId, param, text } from '../../../shared/http.ts';
import { comprobarPersona } from '../../mejora/infra/http.ts';

/** Las áreas de calidad: qué sitio o proceso abarca cada una, quién responde y desde cuándo. En /api/areas-calidad. */
export const areasCalidad = new Hono<AppEnv>();
areasCalidad.use('*', conPermiso('ordenes.ver_todas'));

const hoy = () => nowStamp().slice(0, 10);
/** La que vale un día. */
const VALE = 'z.desde <= ?1 AND (z.hasta IS NULL OR z.hasta >= ?1)';

areasCalidad.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT z.id, z.nombre, z.ubicacion_id, ub.nombre AS ubicacion, z.proceso_id, p.nombre AS proceso, z.responsable_id,
       r.nombre AS responsable, z.desde, z.hasta, ${VALE} AS vigente,
       (SELECT COUNT(*) FROM no_conformidades x WHERE x.area_id = z.id AND x.estado = 'abierta') AS abiertas
     FROM calidad_areas z LEFT JOIN ubicaciones ub ON ub.id = z.ubicacion_id LEFT JOIN sgc_procesos p ON p.id = z.proceso_id
     LEFT JOIN usuarios r ON r.id = z.responsable_id WHERE z.organizacion_id = ?2 ORDER BY z.nombre`,
  )
    .bind(hoy(), orgDe(c.get('user')))
    .all<Omit<OpResponse<'getAreasCalidad'>[number], 'vigente'> & { vigente: number }>();
  return reply<'getAreasCalidad'>(
    c,
    results.map((x) => ({ ...x, vigente: x.vigente === 1 })),
  );
});

async function leer(c: Context<AppEnv>, b: Record<string, unknown>, id: number) {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const f = {
    nombre: text(b.nombre, 'un nombre', 80),
    ubicacion_id: optionalId(b.ubicacion_id, 'Sitio'),
    proceso_id: optionalId(b.proceso_id, 'Proceso'),
    responsable_id: optionalId(b.responsable_id, 'Responsable'),
    desde: optionalDate(b.desde, 'Desde cuándo') ?? hoy(),
    hasta: optionalDate(b.hasta, 'Hasta cuándo'),
  };
  if (f.hasta && f.hasta < f.desde) fail(400, 'Acaba antes de empezar: mira las fechas');
  const es = (tabla: 'ubicaciones' | 'sgc_procesos', x: number | null) =>
    x === null || db.prepare(`SELECT 1 FROM ${tabla} WHERE id = ? AND organizacion_id = ?`).bind(x, org).first();
  if (!(await es('ubicaciones', f.ubicacion_id))) fail(400, 'Ese sitio no existe');
  if (!(await es('sgc_procesos', f.proceso_id))) fail(400, 'Ese proceso no existe');
  await comprobarPersona(db, f.responsable_id, org);
  const otra = await db
    .prepare('SELECT 1 FROM calidad_areas WHERE organizacion_id = ? AND nombre = ? AND id <> ?')
    .bind(org, f.nombre, id)
    .first();
  if (otra) fail(409, 'Ya hay un área con ese nombre');
  return f;
}
const auditoria = (c: Context<AppEnv>, detalle: string) =>
  auditar(c, { accion: 'calidad.area', modulo: 'mejora', objeto: 'calidad_area', detalle });

areasCalidad.post('/', async (c) => {
  requirePermiso(c, 'maestros.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const f = await leer(c, await readOpBody<'postAreasCalidad'>(c), 0);
  const [r] = await db.batch([
    db
      .prepare(
        `INSERT INTO calidad_areas (${Object.keys(f).join(', ')}, organizacion_id, creado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(...Object.values(f), orgDe(u), u.id),
    auditoria(c, `«${f.nombre}»: creada`),
  ]);
  return reply<'postAreasCalidad'>(c, { id: r!.meta.last_row_id }, 201);
});

areasCalidad.put('/:id', async (c) => {
  requirePermiso(c, 'maestros.gestionar');
  const db = c.env.DB;
  const id = param(c);
  const org = orgDe(c.get('user'));
  const x = await db.prepare('SELECT 1 FROM calidad_areas WHERE id = ? AND organizacion_id = ?').bind(id, org).first();
  if (!x) fail(404, 'Esa área no existe');
  const f = await leer(c, await readOpBody<'putAreasCalidadById'>(c), id);
  await db.batch([
    db
      .prepare(
        `UPDATE calidad_areas SET ${Object.keys(f)
          .map((k) => `${k} = ?`)
          .join(', ')} WHERE id = ?`,
      )
      .bind(...Object.values(f), id),
    auditoria(c, `«${f.nombre}»: ${f.hasta ? `vale hasta el ${f.hasta}` : 'cambiada'}`),
  ]);
  return reply<'putAreasCalidadById'>(c, { ok: true });
});

export interface Area {
  id: number;
  responsable_id: number | null;
}

/** El área de una máquina: la del sitio en que está o, si no tiene, la del que lo contiene, y así hacia fuera. */
export const areaDeMaquina = (db: D1Database, org: number, activo: number | null): Promise<Area | null> =>
  activo === null
    ? Promise.resolve(null)
    : db
        .prepare(
          `WITH RECURSIVE sube (id, n) AS (
             SELECT ubicacion_id, 0 FROM activos WHERE id = ?3
             UNION ALL SELECT u.padre_id, n + 1 FROM sube JOIN ubicaciones u ON u.id = sube.id
               WHERE u.padre_id IS NOT NULL AND n < 20)
           SELECT z.id, z.responsable_id FROM sube JOIN calidad_areas z ON z.ubicacion_id = sube.id
           WHERE z.organizacion_id = ?2 AND ${VALE} ORDER BY sube.n, z.id LIMIT 1`,
        )
        .bind(hoy(), org, activo)
        .first<Area>();

/** Un área elegida a mano, que tiene que valer hoy. */
export const areaVigente = async (db: D1Database, org: number, id: number): Promise<Area> =>
  (await db
    .prepare(
      `SELECT z.id, z.responsable_id FROM calidad_areas z WHERE z.id = ?3 AND z.organizacion_id = ?2 AND ${VALE}`,
    )
    .bind(hoy(), org, id)
    .first<Area>()) ?? fail(400, 'Esa área no existe o ya no se usa');
