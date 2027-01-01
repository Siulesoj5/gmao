import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalDate, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { comprobarPersona } from '../../mejora/infra/http.ts';
import { type Notificacion, sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { comprobarProveedor } from '../../proveedores/infra/http.ts';
import { buscarActivo } from './d1-repo.ts';

/** Máquinas que no están en su sitio: dónde están, quién responde de ellas y cuándo vuelven (ADR 0142). */
export const salidas = new Hono<AppEnv>();

const MOTIVOS = ['prestada', 'reparacion', 'almacen', 'traslado', 'obra', 'otro'] as const;
const enEspanol = (dia: string) => dia.split('-').reverse().join('/');
const QUIEN = `COALESCE(p.nombre, pr.nombre) AS quien`;
const DESDE = `activo_salidas x LEFT JOIN usuarios p ON p.id = x.persona_id LEFT JOIN proveedores pr ON pr.id = x.proveedor_id`;

/** Todas las que están fuera, la que antes tenía que volver primero. */
salidas.get('/fuera', async (c) => {
  requirePermiso(c, 'activos.ver');
  const { results } = await c.env.DB.prepare(
    `SELECT x.id, x.activo_id, a.codigo, a.nombre, x.motivo, x.donde, ${QUIEN}, x.salida, x.vuelve
     FROM ${DESDE} JOIN activos a ON a.id = x.activo_id
     WHERE x.vuelta IS NULL AND ${filtroActivos(c.get('user'))} ORDER BY x.vuelve IS NULL, x.vuelve, a.codigo LIMIT 300`,
  ).all<OpResponse<'getActivosFuera'>[number]>();
  return reply<'getActivosFuera'>(c, results);
});

/** Si está fuera y las veces que lo ha estado, la última primero. */
salidas.get('/:id/salidas', async (c) => {
  requirePermiso(c, 'activos.ver');
  const a = await buscarActivo(c.env.DB, param(c), c.get('user'));
  const { results } = await c.env.DB.prepare(
    `SELECT x.id, x.motivo, x.donde, ${QUIEN}, x.salida, x.vuelve, x.nota, x.vuelta, x.como_vuelve, x.nota_vuelta
     FROM ${DESDE} WHERE x.activo_id = ? ORDER BY x.vuelta IS NOT NULL, x.salida DESC, x.id DESC LIMIT 50`,
  )
    .bind(a.id)
    .all<OpResponse<'getActivosByIdSalidas'>[number]>();
  return reply<'getActivosByIdSalidas'>(c, results);
});

salidas.post('/:id/salidas', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const u = c.get('user');
  const a = await buscarActivo(db, param(c), u);
  if (a.estado === 'baja') fail(409, 'Esa máquina está de baja');
  const b = await readOpBody<'postActivosByIdSalidas'>(c);
  const motivo = oneOf(b.motivo, MOTIVOS, 'Por qué sale');
  const donde = text(b.donde, 'dónde va a estar', 160);
  const persona = optionalId(b.persona_id, 'Persona');
  const proveedor = optionalId(b.proveedor_id, 'Proveedor');
  const nota = optionalText(b.nota, 500);
  const hoy = nowStamp().slice(0, 10);
  const salida = optionalDate(b.salida, 'Qué día salió') ?? hoy;
  const vuelve = optionalDate(b.vuelve, 'Cuándo vuelve');
  if (salida > hoy) fail(400, 'Apúntalo el día que salga');
  if (vuelve && vuelve < salida) fail(400, 'No puede volver antes de salir');
  if (persona && proveedor) fail(400, 'Pon una persona o un proveedor, no los dos');
  if (!persona && !proveedor) fail(400, 'Falta quién responde de ella');
  await comprobarPersona(db, persona, orgDe(u));
  await comprobarProveedor(db, proveedor);
  const fuera = 'NOT EXISTS (SELECT 1 FROM activo_salidas WHERE activo_id = ? AND vuelta IS NULL)';
  if (!(await db.prepare(`SELECT ${fuera} AS dentro`).bind(a.id).first<number>('dentro')))
    fail(409, 'Ya está fuera: apunta antes que ha vuelto');
  await db.batch([
    exigir(db, fuera, a.id),
    db
      .prepare(
        `INSERT INTO activo_salidas (activo_id, motivo, donde, persona_id, proveedor_id, salida, vuelve, nota, apuntada_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(a.id, motivo, donde, persona, proveedor, salida, vuelve, nota, u.id),
    auditar(c, { accion: 'activo.salida', objeto: `activo:${a.id}`, detalle: `${a.codigo}: sale a ${donde}` }),
    ...(persona
      ? sentenciasNotificar(db, {
          ...{ para: [persona], organizacion: orgDe(u), tipo: 'accion', enlace: `/activos/${a.id}`, salvo: u.id },
          texto: `Respondes de ${a.codigo} mientras está en ${donde}${vuelve ? `, hasta el ${enEspanol(vuelve)}` : ''}`,
        })
      : []),
  ]);
  return reply<'postActivosByIdSalidas'>(c, { ok: true }, 201);
});

async function laQueEstaFuera(db: D1Database, activo: number, id: number) {
  const x = await db
    .prepare('SELECT id, salida, vuelta, donde FROM activo_salidas WHERE id = ? AND activo_id = ?')
    .bind(id, activo)
    .first<{ id: number; salida: string; vuelta: string | null; donde: string }>();
  if (!x) return fail(404, 'Esa salida no existe');
  return x.vuelta ? fail(409, 'Ya se apuntó que había vuelto') : x;
}

salidas.post('/:id/salidas/:salida/vuelta', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const u = c.get('user');
  const a = await buscarActivo(db, param(c), u);
  const x = await laQueEstaFuera(db, a.id, param(c, 'salida'));
  const b = await readOpBody<'postActivosByIdSalidasBySalidaVuelta'>(c);
  const como = oneOf(b.como, ['bien', 'mal'] as const, 'Cómo vuelve');
  const nota = optionalText(b.nota, 500);
  if (como === 'mal' && !nota) fail(400, 'Di qué le pasa');
  const hoy = nowStamp().slice(0, 10);
  const vuelta = optionalDate(b.vuelta, 'Qué día volvió') ?? hoy;
  if (vuelta > hoy || vuelta < x.salida) fail(400, 'Ese día no puede ser');
  await db.batch([
    exigir(db, '(SELECT vuelta IS NULL FROM activo_salidas WHERE id = ?)', x.id),
    db
      .prepare('UPDATE activo_salidas SET vuelta = ?, como_vuelve = ?, nota_vuelta = ?, vuelta_por = ? WHERE id = ?')
      .bind(vuelta, como, nota, u.id, x.id),
    auditar(c, {
      ...{ accion: 'activo.salida', objeto: `activo:${a.id}` },
      detalle: `${a.codigo}: vuelve ${como} de ${x.donde}`,
    }),
  ]);
  return reply<'postActivosByIdSalidasBySalidaVuelta'>(c, { ok: true });
});

/** Cambiar cuándo vuelve, con el porqué detrás de la nota. */
salidas.put('/:id/salidas/:salida', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const a = await buscarActivo(db, param(c), c.get('user'));
  const x = await laQueEstaFuera(db, a.id, param(c, 'salida'));
  const b = await readOpBody<'putActivosByIdSalidasBySalida'>(c);
  const vuelve = optionalDate(b.vuelve, 'Cuándo vuelve') ?? fail(400, 'Falta cuándo vuelve');
  const motivo = text(b.motivo, 'por qué cambia', 300);
  if (vuelve < nowStamp().slice(0, 10)) fail(400, 'Ese día ya ha pasado');
  await db.batch([
    exigir(db, '(SELECT vuelta IS NULL FROM activo_salidas WHERE id = ?)', x.id),
    db
      .prepare(
        `UPDATE activo_salidas SET vuelve = ?1, nota = substr(CASE WHEN nota = '' THEN ?2 ELSE nota || '. ' || ?2 END, 1, 1000)
         WHERE id = ?3`,
      )
      .bind(vuelve, motivo, x.id),
    auditar(c, {
      ...{ accion: 'activo.salida', objeto: `activo:${a.id}`, motivo },
      detalle: `${a.codigo}: vuelve el ${enEspanol(vuelve)}`,
    }),
  ]);
  return reply<'putActivosByIdSalidasBySalida'>(c, { ok: true });
});

/** Cada noche: las que tenían que haber vuelto. Una vez por cada fecha. */
export async function avisosDeSalidas(db: D1Database, hoy: string): Promise<Notificacion[]> {
  const { results } = await db
    .prepare(
      `SELECT x.id, x.activo_id, x.donde, x.vuelve, x.persona_id, a.codigo, a.organizacion_id
       FROM activo_salidas x JOIN activos a ON a.id = x.activo_id
       WHERE x.vuelta IS NULL AND x.vuelve < ? AND a.estado <> 'baja'`,
    )
    .bind(hoy)
    .all<{
      id: number;
      activo_id: number;
      donde: string;
      vuelve: string;
      persona_id: number | null;
      codigo: string;
      organizacion_id: number;
    }>();
  return results.flatMap((x): Notificacion[] => {
    const comun = {
      ...{ tipo: 'accion' as const, organizacion: x.organizacion_id, enlace: `/activos/${x.activo_id}` },
      texto: `${x.codigo} tenía que haber vuelto de ${x.donde} el ${enEspanol(x.vuelve)}`,
    };
    const clave = `salida:${x.id}:${x.vuelve}`;
    return [
      { ...comun, para: 'activos.editar', clave, ...(x.persona_id ? { salvo: x.persona_id } : {}) },
      ...(x.persona_id ? [{ ...comun, para: [x.persona_id], clave: `${clave}:suya` }] : []),
    ];
  });
}
