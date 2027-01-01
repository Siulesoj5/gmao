import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalId, param } from '../../../shared/http.ts';
import type { Notificacion } from '../../notificaciones/infra/notificar.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { limites } from '../../restricciones/infra/http.ts';
import { CAMPOS_FICHA, type CampoFicha, estadoDeFicha } from '../domain/ficha.ts';
import { buscarActivo } from './d1-repo.ts';

/** La foto principal de la máquina, qué le falta a su ficha y cuándo se revisó. Se monta en /api/activos. */
export const ficha = new Hono<AppEnv>();
ficha.use('*', conPermiso('activos.ver'));

ficha.get('/:id/completa', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const a = await buscarActivo(db, param(c), u);
  const [x, l] = await Promise.all([
    db
      .prepare(
        `SELECT f.sin_dato, f.revisada, u.nombre AS revisada_por FROM activo_fichas f
         LEFT JOIN usuarios u ON u.id = f.revisada_por WHERE f.activo_id = ?`,
      )
      .bind(a.id)
      .first<{ sin_dato: string; revisada: string | null; revisada_por: string | null }>(),
    limites(db, u, 'activos'),
  ]);
  return reply<'getActivosByIdCompleta'>(c, {
    campos: estadoDeFicha(a, JSON.parse(x?.sin_dato ?? '{}') as Record<string, string>, l.ocultos),
    revisada: x?.revisada ?? null,
    revisada_por: x?.revisada_por ?? null,
  });
});

/** Decir que un dato no se sabe o no hace falta, o volver a dejarlo pendiente. */
ficha.put('/:id/completa', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const a = await buscarActivo(db, param(c), c.get('user'));
  const b = await readOpBody<'putActivosByIdCompleta'>(c);
  const campo = oneOf(b.campo, Object.keys(CAMPOS_FICHA) as CampoFicha[], 'Dato');
  const estado = oneOf(b.estado, ['pendiente', 'desconocido', 'no_aplica'] as const, 'Cómo está');
  const nombres = { pendiente: 'pendiente', desconocido: 'no se sabe', no_aplica: 'no hace falta' };
  await db.batch([
    db
      .prepare(
        `INSERT INTO activo_fichas (activo_id, sin_dato) VALUES (?1, json_patch('{}', ?2))
         ON CONFLICT (activo_id) DO UPDATE SET sin_dato = json_patch(sin_dato, ?2)`,
      )
      // Con null, json_patch quita la clave.
      .bind(a.id, JSON.stringify({ [campo]: estado === 'pendiente' ? null : estado })),
    auditar(c, {
      ...{ accion: 'activo.ficha', objeto: `activo:${a.id}` },
      detalle: `${a.codigo}, ${CAMPOS_FICHA[campo]}: ${nombres[estado]}`,
    }),
  ]);
  return reply<'putActivosByIdCompleta'>(c, { ok: true });
});

/** Alguien ha comprobado la ficha delante de la máquina. */
ficha.post('/:id/completa/revisada', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const a = await buscarActivo(db, param(c), c.get('user'));
  await db.batch([
    db
      .prepare(
        `INSERT INTO activo_fichas (activo_id, revisada, revisada_por) VALUES (?1, ?2, ?3)
         ON CONFLICT (activo_id) DO UPDATE SET revisada = ?2, revisada_por = ?3`,
      )
      .bind(a.id, nowStamp(), c.get('user').id),
    auditar(c, { accion: 'activo.ficha', objeto: `activo:${a.id}`, detalle: `${a.codigo}: ficha revisada` }),
  ]);
  return reply<'postActivosByIdCompletaRevisada'>(c, { ok: true });
});

/** Elegir la foto principal entre las que ya tiene, o quitarla. */
ficha.put('/:id/foto', async (c) => {
  requirePermiso(c, 'activos.editar');
  const db = c.env.DB;
  const a = await buscarActivo(db, param(c), c.get('user'));
  const foto = optionalId((await readOpBody<'putActivosByIdFoto'>(c)).adjunto_id, 'Foto');
  if (
    foto !== null &&
    !(await db
      .prepare(
        `SELECT 1 FROM adjuntos WHERE id = ? AND entidad = 'activo' AND entidad_id = ? AND tipo IN ('image/jpeg', 'image/png', 'image/webp')
           AND (retenido IS NULL OR retenido = '' OR liberado IS NOT NULL)`,
      )
      .bind(foto, a.id)
      .first())
  )
    fail(400, 'Elige una foto de esta máquina');
  await db
    .prepare(
      `INSERT INTO activo_fichas (activo_id, foto_id) VALUES (?1, ?2)
       ON CONFLICT (activo_id) DO UPDATE SET foto_id = ?2`,
    )
    .bind(a.id, foto)
    .run();
  return reply<'putActivosByIdFoto'>(c, { ok: true });
});

/** Con cuántos días se avisa de que hay que devolver una máquina o renovar lo acordado. */
const DIAS_ANTES = 30;

/** Cada noche: las que no son de la empresa y se acaba el tiempo. Una vez por cada fecha. */
export async function avisosDeTitularidad(db: D1Database, hoy: string): Promise<Notificacion[]> {
  const { results } = await db
    .prepare(
      `SELECT a.id, a.codigo, a.titularidad_hasta, a.responsable_id, a.organizacion_id FROM activos a
       WHERE a.titularidad_hasta BETWEEN ? AND ? AND a.estado <> 'baja'`,
    )
    .bind(hoy, sumarDias(hoy, DIAS_ANTES))
    .all<{
      id: number;
      codigo: string;
      titularidad_hasta: string;
      responsable_id: number | null;
      organizacion_id: number;
    }>();
  return results.map((x) => ({
    para: x.responsable_id ? [x.responsable_id] : 'activos.editar',
    organizacion: x.organizacion_id,
    tipo: 'contrato',
    texto: `${x.codigo} no es de la empresa y se tiene hasta el ${x.titularidad_hasta.split('-').reverse().join('/')}`,
    enlace: `/activos/${x.id}`,
    clave: `titularidad:${x.id}:${x.titularidad_hasta}`,
  }));
}
