import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { tiene } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalText, param } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { Estado } from '../domain/estados.ts';
import { trabajaEn } from './acceso.ts';
import { laboralesDe, sentenciasCrearOrden } from './crear.ts';
import { apunteHistorial, buscarOrden } from './d1-repo.ts';

/** Qué se hace con un paso que ha salido mal (ADR 0178). Se monta en /api/ordenes. */
export const queda = new Hono<AppEnv>();

const SE_DECIDE = ['en_curso', 'en_espera', 'terminada'];

/**
 * Lo decide quien trabaja en la orden o quien planifica, hasta que se cierra. Si sale otra orden, es una avería de la
 * misma máquina: un aviso, o una orden aprobada si la pide quien planifica.
 */
queda.post('/:id/tareas/:tarea/queda', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const o = await buscarOrden(db, param(c), u);
  const planifica = tiene(u, 'ordenes.planificar');
  if (!planifica && !(await trabajaEn(c, o))) fail(403, 'No tienes permiso para esto');
  if (!SE_DECIDE.includes(o.estado)) fail(409, 'Se decide desde que empieza el trabajo hasta que se cierra la orden');
  const t = await db
    .prepare(
      `SELECT id, texto, resultado, tipo, valor, unidad, respuesta, comentario, queda FROM orden_tareas
       WHERE id = ? AND orden_id = ?`,
    )
    .bind(param(c, 'tarea'), o.id)
    .first<{
      id: number;
      texto: string;
      resultado: string;
      tipo: string;
      valor: number | null;
      unidad: string;
      respuesta: string;
      comentario: string;
      queda: string;
    }>();
  if (!t) fail(404, 'Esa tarea no existe');
  if (t.resultado !== 'mal') fail(409, 'Solo se decide de lo que ha salido mal');
  if (t.queda === 'orden') fail(409, 'De ese paso ya ha salido una orden');
  const b = await readOpBody<'postOrdenesByIdTareasByTareaQueda'>(c);
  const que = oneOf(b.queda, ['arreglado', 'orden', 'asi'] as const, 'Qué se hace');
  const nota = optionalText(b.nota, 500);
  if (que === 'asi' && !nota) fail(400, 'Di por qué se deja así');

  const nueva = que === 'orden' ? '(SELECT MAX(id) FROM ordenes)' : 'NULL';
  const malas = await db
    .prepare(
      `SELECT group_concat(punto || ', ' || nombre || ': ' || COALESCE(replace(valor, '.', ',') || ' ' || unidad, texto), '; ') AS malas
       FROM orden_tarea_casillas WHERE tarea_id = ? AND mal = 1`,
    )
    .bind(t.id)
    .first<string>('malas');
  const visto = malas ?? (t.valor !== null ? `${String(t.valor).replace('.', ',')} ${t.unidad}`.trim() : t.respuesta);
  const crear =
    que === 'orden'
      ? sentenciasCrearOrden(
          db,
          {
            ...{ activo_id: o.activo_id, tipo: 'correctiva', modalidad: 'diferido', prioridad: 3 },
            estado: planifica ? 'pendiente' : 'aviso',
            solicitante_id: u.id,
            titulo: `Arreglar: ${t.texto}`.slice(0, 160),
            descripcion: [
              `Ha salido mal en la orden ${o.id} (${o.titulo})${visto ? `: ${visto}` : ''}.`,
              ...[t.comentario, nota].filter(Boolean),
            ].join('\n'),
            comentario: `Sale de la orden ${o.id}`,
          },
          await laboralesDe(db, { tipo: 'correctiva', activo_id: o.activo_id }),
        )
      : [];
  const r = await db.batch<{ id: number }>([
    ...crear,
    exigir(
      db,
      "EXISTS (SELECT 1 FROM orden_tareas WHERE id = ? AND resultado = 'mal' AND queda = ?)",
      ...[t.id, t.queda],
    ),
    exigir(db, '(SELECT estado FROM ordenes WHERE id = ?) = ?', o.id, o.estado),
    db
      .prepare(
        `UPDATE orden_tareas SET queda = ?, queda_nota = ?, queda_usuario_id = ?, queda_decidido = ?,
           queda_orden_id = ${nueva} WHERE id = ?`,
      )
      .bind(que, nota, u.id, nowStamp(), t.id),
    ...(que === 'orden'
      ? [
          apunteHistorial(
            ...([db, o.id, u.id, o.estado as Estado, o.estado as Estado] as const),
            `Sale otra orden para arreglar: ${t.texto}`,
          ),
        ]
      : []),
  ]);
  return reply<'postOrdenesByIdTareasByTareaQueda'>(c, {
    ok: true,
    orden_id: que === 'orden' ? r[0]!.results[0]!.id : null,
  });
});

/** No se cierra una orden sin decir qué se hace con cada cosa que ha salido mal. */
export async function exigirDecidido(db: D1Database, ordenId: number): Promise<void> {
  const t = await db
    .prepare(
      "SELECT texto FROM orden_tareas WHERE orden_id = ? AND resultado = 'mal' AND queda = '' ORDER BY posicion LIMIT 1",
    )
    .bind(ordenId)
    .first<{ texto: string }>();
  if (t) fail(409, `Antes de cerrarla, di qué se hace con lo que ha salido mal: «${t.texto}»`);
}
