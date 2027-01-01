import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  flag,
  nowStamp,
  oneOf,
  optionalDate,
  optionalId,
  optionalInteger,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { comprobarPersona } from '../../mejora/infra/http.ts';
import { GRAVEDADES } from '../domain/cierre.ts';
import type { ReglasTipo } from '../domain/tipos.ts';

/** Los tipos de no conformidad de la organización. Se monta en /api/tipos-no-conformidad. */
export const tiposNoConformidad = new Hono<AppEnv>();
tiposNoConformidad.use('*', conPermiso('ordenes.ver_todas'));

interface Version extends ReglasTipo {
  id: number;
  tipo_id: number;
  numero: number;
  desde: string;
  nombre: string;
  cuando: string;
  responsable_id: number | null;
  responsable: string | null;
  autoriza_id: number | null;
  autoriza: string | null;
  persona: string | null;
  creado: string;
}

tiposNoConformidad.get('/', async (c) => {
  const org = orgDe(c.get('user'));
  const hoy = nowStamp().slice(0, 10);
  const [{ results: tipos }, { results: versiones }] = await Promise.all([
    c.env.DB.prepare('SELECT id, activo FROM calidad_tipos WHERE organizacion_id = ?')
      .bind(org)
      .all<{ id: number; activo: number }>(),
    c.env.DB.prepare(
      `SELECT v.id, v.tipo_id, v.numero, v.desde, v.nombre, v.cuando, v.gravedad_minima, v.responsable_id,
         r.nombre AS responsable, v.autoriza_id, z.nombre AS autoriza, v.dias_menor, v.dias_mayor, v.dias_critica,
         p.nombre AS persona, v.creado
       FROM calidad_tipos t JOIN calidad_tipo_versiones v ON v.tipo_id = t.id LEFT JOIN usuarios r ON r.id = v.responsable_id
       LEFT JOIN usuarios z ON z.id = v.autoriza_id LEFT JOIN usuarios p ON p.id = v.creado_por
       WHERE t.organizacion_id = ? ORDER BY v.numero DESC`,
    )
      .bind(org)
      .all<Version>(),
  ]);
  return reply<'getTiposNoConformidad'>(
    c,
    tipos
      .map((t) => {
        const suyas = versiones
          .filter((v) => v.tipo_id === t.id)
          .map(({ tipo_id, ...v }) => {
            void tipo_id;
            return v;
          });
        return {
          id: t.id,
          activo: t.activo === 1,
          // La que vale hoy. Uno nuevo que empieza otro día todavía no tiene.
          vigente: suyas.find((v) => v.desde <= hoy)?.numero ?? null,
          versiones: suyas,
        };
      })
      .sort((a, b) => a.versiones[0]!.nombre.localeCompare(b.versiones[0]!.nombre, 'es')),
  );
});

async function leer(c: Context<AppEnv>, b: Record<string, unknown>) {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const hoy = nowStamp().slice(0, 10);
  const desde = optionalDate(b.desde, 'Desde cuándo') ?? hoy;
  if (desde < hoy) fail(400, 'Un cambio vale desde hoy o desde más adelante: lo que ya pasó no se cambia');
  const dias = (g: (typeof GRAVEDADES)[number]) => optionalInteger(b[`dias_${g}`], 'Días', 0, 730);
  const f = {
    desde,
    nombre: text(b.nombre, 'un nombre', 80),
    cuando: optionalText(b.cuando, 500),
    gravedad_minima: b.gravedad_minima ? oneOf(b.gravedad_minima, GRAVEDADES, 'Gravedad') : null,
    responsable_id: optionalId(b.responsable_id, 'Responsable'),
    autoriza_id: optionalId(b.autoriza_id, 'Quién autoriza'),
    ...{ dias_menor: dias('menor'), dias_mayor: dias('mayor'), dias_critica: dias('critica') },
  };
  // Lo más grave no puede esperar más que lo menos grave.
  const puestos = [f.dias_critica, f.dias_mayor, f.dias_menor].filter((d) => d !== null);
  if (puestos.some((d, i) => i > 0 && d < puestos[i - 1]!))
    fail(400, 'Lo más grave tiene que tener el plazo más corto');
  await comprobarPersona(db, f.responsable_id, org);
  await comprobarPersona(db, f.autoriza_id, org);
  return f;
}
/** El último nombre de cada tipo en uso: no puede haber dos iguales. */
async function sinRepetir(c: Context<AppEnv>, nombre: string, salvo: number) {
  const otro = await c.env.DB.prepare(
    `SELECT 1 FROM calidad_tipos t JOIN calidad_tipo_versiones v ON v.tipo_id = t.id
       AND v.numero = (SELECT MAX(numero) FROM calidad_tipo_versiones WHERE tipo_id = t.id)
     WHERE t.organizacion_id = ? AND t.activo = 1 AND t.id <> ? AND lower(v.nombre) = lower(?)`,
  )
    .bind(orgDe(c.get('user')), salvo, nombre)
    .first();
  if (otro) fail(409, 'Ya hay un tipo con ese nombre');
}
const guardar = (db: D1Database, tipo: number | null, numero: number, f: Awaited<ReturnType<typeof leer>>, u: number) =>
  db
    .prepare(
      `INSERT INTO calidad_tipo_versiones (tipo_id, numero, ${Object.keys(f).join(', ')}, creado_por)
       VALUES (COALESCE(?, last_insert_rowid()), ?, ${Object.keys(f)
         .map(() => '?')
         .join(', ')}, ?)`,
    )
    .bind(tipo, numero, ...Object.values(f), u);

tiposNoConformidad.post('/', async (c) => {
  requirePermiso(c, 'maestros.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const f = await leer(c, await readOpBody<'postTiposNoConformidad'>(c));
  await sinRepetir(c, f.nombre, 0);
  const [r] = await db.batch<{ id: number }>([
    db.prepare('INSERT INTO calidad_tipos (organizacion_id) VALUES (?) RETURNING id').bind(orgDe(u)),
    guardar(db, null, 1, f, u.id),
    auditar(c, { accion: 'calidad.tipo', modulo: 'mejora', objeto: 'calidad_tipo', detalle: `«${f.nombre}»: creado` }),
  ]);
  return reply<'postTiposNoConformidad'>(c, { id: r!.results[0]!.id }, 201);
});

/** Un cambio es una versión nueva. También se puede retirar o volver a usar. */
tiposNoConformidad.put('/:id', async (c) => {
  requirePermiso(c, 'maestros.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const t = await db
    .prepare(
      `SELECT t.id, t.activo, (SELECT MAX(numero) FROM calidad_tipo_versiones WHERE tipo_id = t.id) AS ultima
       FROM calidad_tipos t WHERE t.id = ? AND t.organizacion_id = ?`,
    )
    .bind(param(c), orgDe(u))
    .first<{ id: number; activo: number; ultima: number }>();
  if (!t) return fail(404, 'Ese tipo no existe');
  const b = await readOpBody<'putTiposNoConformidadById'>(c);
  const activo = flag(b.activo, t.activo === 1);
  const f = await leer(c, b);
  if (activo) await sinRepetir(c, f.nombre, t.id);
  const cual = '(SELECT MAX(numero) FROM calidad_tipo_versiones WHERE tipo_id = ?) = ?';
  await db.batch([
    exigir(db, cual, t.id, b.version ?? t.ultima),
    db.prepare('UPDATE calidad_tipos SET activo = ? WHERE id = ?').bind(activo, t.id),
    guardar(db, t.id, t.ultima + 1, f, u.id),
    auditar(c, {
      ...{ accion: 'calidad.tipo', modulo: 'mejora', objeto: `calidad_tipo:${t.id}` },
      detalle: `«${f.nombre}»: ${activo === t.activo ? `versión ${t.ultima + 1}, desde el ${f.desde}` : activo ? 'se vuelve a usar' : 'retirado'}`,
    }),
  ]);
  return reply<'putTiposNoConformidadById'>(c, { ok: true });
});

export type TipoVigente = Pick<Version, 'id' | 'tipo_id' | 'nombre' | 'responsable_id' | 'autoriza_id'> & ReglasTipo;
const COLUMNAS = `v.id, v.tipo_id, v.nombre, v.responsable_id, v.autoriza_id, v.gravedad_minima, v.dias_menor, v.dias_mayor,
  v.dias_critica`;

/** Las reglas que valen hoy para un tipo en uso de la organización. */
export async function tipoVigente(db: D1Database, org: number, tipo: number | null): Promise<TipoVigente | null> {
  if (tipo === null) return null;
  return (
    (await db
      .prepare(
        `SELECT ${COLUMNAS} FROM calidad_tipo_versiones v JOIN calidad_tipos t ON t.id = v.tipo_id
         WHERE t.id = ? AND t.organizacion_id = ? AND t.activo = 1 AND v.desde <= ? ORDER BY v.numero DESC LIMIT 1`,
      )
      .bind(tipo, org, nowStamp().slice(0, 10))
      .first<TipoVigente>()) ?? fail(400, 'Ese tipo no existe o todavía no se usa')
  );
}
/** Las que valían cuando se le puso el tipo a una no conformidad. */
export const tipoDeVersion = (db: D1Database, version: number | null) =>
  version === null
    ? Promise.resolve(null)
    : db.prepare(`SELECT ${COLUMNAS} FROM calidad_tipo_versiones v WHERE v.id = ?`).bind(version).first<TipoVigente>();
