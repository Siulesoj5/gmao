import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { flag, nowStamp, oneOf, optionalId, optionalNumber, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { buscarOrden } from '../../ordenes/infra/d1-repo.ts';
import { ordenar, type Relacion } from '../domain/red.ts';
import { buscarParada, type Fila, leerRed } from './consultas.ts';

/** Los trabajos de una parada y lo que va antes de cada uno. Se monta dentro de /api/paradas, que ya pide el permiso. */
export const trabajos = new Hono<AppEnv>();

const FASES = ['preparacion', 'intervencion', 'pruebas', 'retorno'] as const;
const RELACIONES = ['FC', 'CC', 'FF', 'CF'] as const satisfies readonly Relacion[];
const MAXIMO = 200;

async function abierta(c: Context<AppEnv>): Promise<Fila> {
  const p = await buscarParada(c);
  if (p.estado === 'terminada' || p.estado === 'cancelada') fail(409, 'La parada ya está acabada');
  return p;
}

async function leer(c: Context<AppEnv>, p: Fila, id: number | null) {
  const db = c.env.DB;
  const b = await readOpBody<'postParadasByIdTrabajos'>(c);
  const fase = oneOf(b.fase, FASES, 'Fase');
  const horas = optionalNumber(b.horas, 'Horas', 0, 5000) ?? fail(400, 'Pon cuántas horas lleva, o 0 si es un hito');
  const optimista = optionalNumber(b.optimista, 'Horas si va bien', 0, 5000);
  const pesimista = optionalNumber(b.pesimista, 'Horas si va mal', 0, 5000);
  if ((optimista === null) !== (pesimista === null)) fail(400, 'Pon las horas si va bien y si va mal, o ninguna');
  if (optimista !== null && pesimista !== null && !(optimista <= horas && horas <= pesimista))
    fail(400, 'Las horas normales van entre las de si va bien y las de si va mal');
  const orden = optionalId(b.orden_id, 'Orden');
  const { trabajos: hay, deps } = await leerRed(db, p.id);
  if (orden !== null && hay.find((t) => t.id === id)?.orden_id !== orden) {
    const o = await buscarOrden(db, orden, c.get('user'));
    if (!['pendiente', 'asignada', 'en_curso', 'en_espera'].includes(o.estado))
      fail(409, 'Solo se añaden órdenes aprobadas y sin terminar');
    const [suya, otra] = await Promise.all([
      db.prepare('SELECT 1 FROM parada_activos WHERE parada_id = ? AND activo_id = ?').bind(p.id, o.activo_id).first(),
      db
        .prepare(
          `SELECT q.nombre FROM parada_trabajos t JOIN paradas q ON q.id = t.parada_id
           WHERE t.orden_id = ? AND t.id IS NOT ? AND q.estado IN ('propuesta', 'acordada')`,
        )
        .bind(o.id, id)
        .first<{ nombre: string }>(),
    ]);
    if (!suya) fail(409, 'Esa orden es de una máquina que no para');
    if (otra) fail(409, `Esa orden ya está en «${otra.nombre}»`);
  }
  const antes = (Array.isArray(b.antes) ? b.antes : []).map((x) => ({
    id: Number(x?.id),
    tipo: oneOf(x?.tipo ?? 'FC', RELACIONES, 'Cómo dependen'),
    desfase: optionalNumber(x?.desfase, 'Horas entre uno y otro', -1000, 1000) ?? 0,
    obligatoria: flag(x?.obligatoria, true),
  }));
  if (new Set(antes.map((x) => x.id)).size !== antes.length) fail(400, 'Hay un trabajo repetido en lo que va antes');
  if (antes.some((x) => !hay.some((t) => t.id === x.id))) fail(400, 'Lo que va antes no es de esta parada');
  if (id !== null) {
    const nuevas = [
      ...deps.filter((d) => d.despues_id !== id),
      ...antes.map((x) => ({ antes_id: x.id, despues_id: id, tipo: x.tipo, desfase: x.desfase })),
    ];
    if (
      antes.some((x) => x.id === id) ||
      !ordenar(
        hay.map((t) => t.id),
        nuevas,
      )
    )
      fail(409, 'Así un trabajo acabaría dependiendo de sí mismo');
  }
  const noAntes = optionalNumber(b.no_antes, 'No antes de', 0, 10_000) ?? 0;
  return {
    n: hay.length,
    campos: [fase, text(b.nombre, 'qué se hace', 160), orden, horas, optimista, pesimista, noAntes],
    antes: JSON.stringify(antes),
  };
}
const ponerAntes = (db: D1Database, de: string, antes: string) =>
  db
    .prepare(
      `INSERT INTO parada_dependencias (antes_id, despues_id, tipo, desfase, obligatoria)
       SELECT value ->> 'id', ${de}, value ->> 'tipo', value ->> 'desfase', value ->> 'obligatoria' FROM json_each(?)`,
    )
    .bind(antes);
const sigue = (db: D1Database, p: Fila) => exigir(db, '(SELECT estado FROM paradas WHERE id = ?) = ?', p.id, p.estado);

trabajos.post('/:id/trabajos', async (c) => {
  const p = await abierta(c);
  const x = await leer(c, p, null);
  if (x.n >= MAXIMO) fail(409, `Una parada tiene como mucho ${MAXIMO} trabajos`);
  const db = c.env.DB;
  const [, r] = await db.batch<{ id: number }>([
    sigue(db, p),
    db
      .prepare(
        `INSERT INTO parada_trabajos (fase, nombre, orden_id, horas, optimista, pesimista, no_antes, parada_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(...x.campos, p.id),
    ponerAntes(db, '(SELECT MAX(id) FROM parada_trabajos)', x.antes),
  ]);
  return reply<'postParadasByIdTrabajos'>(c, { id: r!.results[0]!.id }, 201);
});

async function buscarTrabajo(c: Context<AppEnv>) {
  const p = await abierta(c);
  const t =
    (await c.env.DB.prepare('SELECT id, orden_id FROM parada_trabajos WHERE id = ? AND parada_id = ?')
      .bind(param(c, 'trabajo'), p.id)
      .first<{ id: number; orden_id: number | null }>()) ?? fail(404, 'Ese trabajo no existe');
  return { p, t };
}

trabajos.put('/:id/trabajos/:trabajo', async (c) => {
  const { p, t } = await buscarTrabajo(c);
  const x = await leer(c, p, t.id);
  const db = c.env.DB;
  await db.batch([
    sigue(db, p),
    db
      .prepare(
        `UPDATE parada_trabajos SET fase = ?, nombre = ?, orden_id = ?, horas = ?, optimista = ?, pesimista = ?,
           no_antes = ? WHERE id = ?`,
      )
      .bind(...x.campos, t.id),
    db.prepare('DELETE FROM parada_dependencias WHERE despues_id = ?').bind(t.id),
    ponerAntes(db, String(t.id), x.antes),
  ]);
  return reply<'putParadasByIdTrabajosByTrabajo'>(c, { ok: true });
});

trabajos.delete('/:id/trabajos/:trabajo', async (c) => {
  const { t } = await buscarTrabajo(c);
  await c.env.DB.prepare('DELETE FROM parada_trabajos WHERE id = ?').bind(t.id).run();
  return reply<'deleteParadasByIdTrabajosByTrabajo'>(c, { ok: true });
});

trabajos.post('/:id/trabajos/:trabajo/hecho', async (c) => {
  const { p, t } = await buscarTrabajo(c);
  if (p.estado !== 'acordada') fail(409, 'Primero hay que acordar la parada');
  if (t.orden_id !== null) fail(409, 'Este trabajo se da por hecho al terminar su orden');
  const hecho = flag((await readOpBody<'postParadasByIdTrabajosByTrabajoHecho'>(c)).hecho, true);
  await c.env.DB.prepare('UPDATE parada_trabajos SET hecho = ?, hecho_por_id = ? WHERE id = ?')
    .bind(hecho ? nowStamp() : null, hecho ? c.get('user').id : null, t.id)
    .run();
  return reply<'postParadasByIdTrabajosByTrabajoHecho'>(c, { ok: true });
});
