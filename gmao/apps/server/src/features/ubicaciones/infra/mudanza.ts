import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { ApiException, fail } from '../../../shared/errors.ts';
import { flag, nowStamp, optionalInteger, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { comprobarClase, comprobarPadre } from '../domain/arbol.ts';
import { cambianDeContenido, type Mudanza, rutasQueCambian } from '../domain/mudanza.ts';
import { clasesDe, comprobarNombre, todas, type Ubicacion } from './arbol.ts';

/**
 * Mover una ubicación con todo lo que tiene dentro, o juntarla con otra que es la misma, viendo antes lo que cambia
 * (ADR 0198). Cada máquina guarda en su historial dónde estaba. Se monta en /api/ubicaciones.
 */
export const mudanza = new Hono<AppEnv>();

type Previa = OpResponse<'getUbicacionesByIdMover'>;

/** Por qué no se puede, o null. */
async function impedimento(db: D1Database, org: number, filas: readonly Ubicacion[], m: Mudanza) {
  const u = filas.find((f) => f.id === m.id)!;
  const clases = await clasesDe(db, org);
  try {
    if (!m.juntar) {
      if (u.padre_id === m.destino) return 'Ya está ahí';
      comprobarPadre(filas, m.id, m.destino);
      comprobarNombre(filas, u.nombre, m.destino, m.id);
      comprobarClase(filas, clases, { id: m.id, padre_id: m.destino, tipo: u.tipo });
      return null;
    }
    const queda = filas.find((f) => f.id === m.destino) ?? fail(400, 'Elige con cuál se junta');
    if (queda.id === u.id) fail(400, 'Tienen que ser dos ubicaciones distintas');
    comprobarPadre(filas, m.id, m.destino);
    if (!queda.activo) fail(400, `«${queda.nombre}» está de baja`);
    for (const h of filas.filter((f) => f.padre_id === u.id)) {
      comprobarNombre(filas, h.nombre, queda.id, h.id);
      comprobarClase(filas, clases, { id: h.id, padre_id: queda.id, tipo: h.tipo });
    }
  } catch (e) {
    if (e instanceof ApiException) return e.message;
    throw e;
  }
  const x = (await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM inventarios WHERE ubicacion_id = ?1 AND estado = 'abierto')
         + (SELECT COUNT(*) FROM inventario_lineas l JOIN inventarios i ON i.id = l.inventario_id
            WHERE i.estado = 'abierto' AND (l.esperada_id = ?1 OR l.vista_id = ?1)) AS inventarios,
         (SELECT COUNT(DISTINCT ubicacion_id) FROM calidad_areas WHERE ubicacion_id IN (?1, ?2)) AS areas`,
    )
    .bind(m.id, m.destino)
    .first<{ inventarios: number; areas: number }>())!;
  if (x.inventarios) return 'Hay un inventario abierto con máquinas de ahí: ciérralo antes';
  return x.areas > 1 ? 'Las dos tienen un área de calidad: deja solo una antes' : null;
}

async function previa(c: Context<AppEnv>, m: Mudanza) {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const filas = await todas(db, org);
  const u = filas.find((f) => f.id === m.id) ?? fail(404, 'Esa ubicación no existe');
  const impide = await impedimento(db, org, filas, m);
  const cambian = impide === null ? rutasQueCambian(filas, m) : [];
  const ids = JSON.stringify(cambian.map((x) => x.id));
  // Lo que mira un sitio entero ve más o menos máquinas. Al juntar, además, lo que miraba la que desaparece.
  const miran = JSON.stringify(impide === null ? [...cambianDeContenido(filas, m), ...(m.juntar ? [m.id] : [])] : []);
  const en = (tabla: string, y = '') =>
    `(SELECT COUNT(*) FROM json_each(?1) j JOIN ${tabla} x ON x.ubicacion_id = j.value ${y})`;
  const [n, objetivos, pantallas] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT ${en('activos', "WHERE x.estado <> 'baja'")} AS maquinas, ${en('almacenes')} AS almacenes,
           ${en('posiciones')} AS puestos, ${en('instrumentos')} AS instrumentos, ${en('calidad_areas')} AS areas`,
      )
      .bind(ids),
    db
      .prepare(
        `SELECT DISTINCT u.nombre FROM json_each(?) j JOIN indicador_objetivos x ON x.ubicacion_id = j.value
           JOIN ubicaciones u ON u.id = x.ubicacion_id ORDER BY u.nombre`,
      )
      .bind(miran),
    db
      .prepare('SELECT x.nombre FROM json_each(?) j JOIN pantallas x ON x.ubicacion_id = j.value ORDER BY x.nombre')
      .bind(miran),
  ]);
  const nombres = (r: { results: unknown[] } | undefined) => (r!.results as { nombre: string }[]).map((x) => x.nombre);
  const datos: Previa = {
    antes: u.ruta,
    despues: cambian[0]?.despues ?? '',
    impide,
    sitios: cambian.length - 1 < 0 ? 0 : cambian.length - 1,
    ...(n!.results[0] as unknown as Pick<Previa, 'maquinas' | 'almacenes' | 'puestos' | 'instrumentos' | 'areas'>),
    ...{ objetivos: nombres(objetivos), pantallas: nombres(pantallas) },
  };
  return { u, filas, cambian, datos };
}

mudanza.get('/:id/mover', async (c) => {
  requirePermiso(c, 'maestros.gestionar');
  const destino = optionalInteger(c.req.query('destino'), 'Destino', 0, 1e9) || null;
  const { datos } = await previa(c, { id: param(c), destino, juntar: c.req.query('juntar') === '1' });
  return reply<'getUbicacionesByIdMover'>(c, datos);
});

mudanza.post('/:id/mover', async (c) => {
  requirePermiso(c, 'maestros.gestionar');
  const db = c.env.DB;
  const b = await readOpBody<'postUbicacionesByIdMover'>(c);
  const m: Mudanza = {
    id: param(c),
    destino: optionalInteger(b.destino, 'Destino', 0, 1e9) || null,
    juntar: flag(b.juntar, false) === 1,
  };
  const motivo = text(b.motivo, 'por qué', 300);
  const { u, filas, cambian, datos } = await previa(c, m);
  if (datos.impide) fail(409, datos.impide);
  if (datos.sitios !== b.sitios || datos.maquinas !== b.maquinas)
    fail(409, 'Ha cambiado mientras lo mirabas: compruébalo otra vez');
  const padre = (id: number) => `(SELECT COALESCE(padre_id, 0) FROM ubicaciones WHERE id = ${id})`;
  const pasa = (tabla: string, mas = '') =>
    db.prepare(`UPDATE ${tabla} SET ubicacion_id = ?2${mas} WHERE ubicacion_id = ?1`).bind(m.id, m.destino);
  const queda = filas.find((f) => f.id === m.destino);
  await db.batch([
    // Que nadie lo haya movido, ni haya movido el destino, entre tanto: se podría hacer un bucle.
    exigir(
      db,
      `${padre(u.id)} = ? AND (? = 0 OR EXISTS (SELECT 1 FROM ubicaciones WHERE id = ?))`,
      ...[u.padre_id ?? 0, m.destino ?? 0, m.destino ?? 0],
    ),
    ...(queda ? [exigir(db, `${padre(queda.id)} = ?`, queda.padre_id ?? 0)] : []),
    db
      .prepare(
        `INSERT INTO activo_eventos (activo_id, tipo, fecha, antes, despues, motivo, usuario_id)
         SELECT a.id, 'traslado', ?2, j.value ->> 'antes', j.value ->> 'despues', ?3, ?4
         FROM json_each(?1) j JOIN activos a ON a.ubicacion_id = j.value ->> 'id' WHERE a.estado <> 'baja'`,
      )
      .bind(JSON.stringify(cambian), nowStamp().slice(0, 10), motivo, c.get('user').id),
    ...(m.juntar
      ? [
          pasa('activos', ', version = version + 1'),
          ...['almacenes', 'posiciones', 'instrumentos', 'calidad_areas', 'pantallas'].map((t) => pasa(t)),
          db.prepare('UPDATE ubicaciones SET padre_id = ? WHERE padre_id = ?').bind(m.destino, m.id),
          db.prepare('UPDATE ubicaciones SET activo = 0 WHERE id = ?').bind(m.id),
        ]
      : [db.prepare('UPDATE ubicaciones SET padre_id = ? WHERE id = ?').bind(m.destino, m.id)]),
    auditar(c, {
      ...{ accion: m.juntar ? 'ubicacion.juntar' : 'ubicacion.mover', modulo: 'maestros', objeto: `ubicacion:${m.id}` },
      detalle: `${datos.antes} → ${datos.despues} (${datos.sitios} sitios dentro y ${datos.maquinas} máquinas)`,
      motivo,
    }),
  ]);
  return reply<'postUbicacionesByIdMover'>(c, { ok: true });
});
