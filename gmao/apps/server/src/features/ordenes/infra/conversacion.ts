import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalId, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { aplicarPausas, sentenciasPlazos, vencimientosLaborales } from '../../atencion/infra/plazos.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import type { Permiso } from '../../usuarios/domain/roles.ts';
import { ABIERTAS, type Estado } from '../domain/estados.ts';
import { puedeVer, trabajaEn } from './acceso.ts';
import { sentenciaVolverAServicio } from './crear.ts';
import { sentenciasPasarVinculos } from './vinculos.ts';
import { apunteHistorial, buscarOrden, type FilaOrden } from './d1-repo.ts';

/**
 * Lo que se habla de una orden, preguntar a quien avisó y unir un aviso repetido al que ya había (ADR 0034). Se monta en
 * /api/ordenes.
 */
export const conversacion = new Hono<AppEnv>();

async function buscar(c: Context<AppEnv>): Promise<{ o: FilaOrden; taller: boolean }> {
  const o = await buscarOrden(c.env.DB, param(c), c.get('user'));
  if (!(await puedeVer(c, o))) fail(404, 'Esa orden no existe');
  return { o, taller: tiene(c.get('user'), 'ordenes.ver_todas') || (await trabajaEn(c, o)) };
}

conversacion.get('/:id/conversacion', async (c) => {
  const db = c.env.DB;
  const { o, taller } = await buscar(c);
  type R = OpResponse<'getOrdenesByIdConversacion'>;
  const [fila, mensajes, unidas] = await Promise.all([
    db
      .prepare('SELECT estado_observado, detectada, duplicada_de, espera_respuesta FROM ordenes WHERE id = ?')
      .bind(o.id)
      .first<Pick<R, 'estado_observado' | 'detectada' | 'duplicada_de' | 'espera_respuesta'>>(),
    db
      .prepare(
        `SELECT m.id, m.tipo, m.texto, m.creado, m.usuario_id, u.nombre AS usuario FROM orden_mensajes m
         LEFT JOIN usuarios u ON u.id = m.usuario_id WHERE m.orden_id = ? ${taller ? '' : "AND m.tipo <> 'nota'"}
         ORDER BY m.id`,
      )
      .bind(o.id)
      .all<R['mensajes'][number]>(),
    // Quien solo avisó no ve los avisos de otras personas.
    taller
      ? db
          .prepare('SELECT id, titulo FROM ordenes WHERE duplicada_de = ? ORDER BY id')
          .bind(o.id)
          .all<R['unidas'][number]>()
      : { results: [] },
  ]);
  return reply<'getOrdenesByIdConversacion'>(c, {
    ...fila!,
    mensajes: mensajes.results,
    unidas: unidas.results,
    puede_anotar: taller,
    puede_preguntar: puedePreguntar(c, o),
  });
});

const puedePreguntar = (c: Context<AppEnv>, o: FilaOrden): boolean =>
  tiene(c.get('user'), 'ordenes.planificar') &&
  o.estado === 'aviso' &&
  o.solicitante_id !== null &&
  o.solicitante_id !== c.get('user').id;

conversacion.post('/:id/mensajes', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const { o, taller } = await buscar(c);
  // Ver la orden no basta para escribir: quien solo consulta lee la conversación, pero no participa.
  const participa =
    o.solicitante_id === u.id ||
    ['ordenes.avisar', 'ordenes.ejecutar', 'ordenes.planificar'].some((p) => tiene(u, p as Permiso)) ||
    (await trabajaEn(c, o));
  if (!participa) fail(403, 'Quien solo consulta no escribe en la conversación de la orden');
  const b = await readOpBody<'postOrdenesByIdMensajes'>(c);
  const tipo = oneOf(b.tipo ?? 'mensaje', ['mensaje', 'pregunta', 'nota'] as const, 'Tipo de mensaje');
  const texto = text(b.texto, 'el mensaje', 2000);
  if (tipo === 'nota' && !taller) fail(403, 'Las notas internas son de mantenimiento');
  if (tipo === 'pregunta' && !puedePreguntar(c, o))
    fail(409, 'Solo se pregunta a quien avisó mientras el aviso está sin aprobar');
  const espera = await db
    .prepare('SELECT espera_respuesta FROM ordenes WHERE id = ?')
    .bind(o.id)
    .first<{ espera_respuesta: string | null }>();
  const contesta = o.solicitante_id === u.id && Boolean(espera?.espera_respuesta) && tipo === 'mensaje';
  const aviso = (para: number[] | 'ordenes.planificar', que: string) =>
    sentenciasNotificar(db, {
      para,
      organizacion: orgDe(u),
      tipo: 'conversacion',
      texto: `${que} (orden ${o.id}, ${o.activo_codigo}): ${texto}`.slice(0, 300),
      enlace: `/ordenes/${o.id}`,
      salvo: u.id,
    });
  await db.batch([
    db
      .prepare('INSERT INTO orden_mensajes (orden_id, usuario_id, tipo, texto) VALUES (?, ?, ?, ?)')
      .bind(o.id, u.id, tipo, texto),
    ...(tipo === 'pregunta'
      ? [db.prepare('UPDATE ordenes SET espera_respuesta = ? WHERE id = ?').bind(nowStamp(), o.id)]
      : contesta
        ? [db.prepare('UPDATE ordenes SET espera_respuesta = NULL WHERE id = ?').bind(o.id)]
        : []),
    // Una nota interna no avisa a quien avisó. Lo que escribe quien avisó llega a quien la lleva o, si nadie, a quien planifica.
    ...(o.solicitante_id === u.id
      ? aviso(
          o.asignado_id && o.asignado_id !== u.id ? [o.asignado_id] : 'ordenes.planificar',
          'Mensaje de quien avisó',
        )
      : tipo !== 'nota' && o.solicitante_id !== null
        ? aviso([o.solicitante_id], tipo === 'pregunta' ? 'Mantenimiento te pregunta' : 'Mensaje de mantenimiento')
        : []),
  ]);
  return reply<'postOrdenesByIdMensajes'>(c, { ok: true });
});

/** El aviso repetido se cancela y queda unido al otro. No se borra: conserva quién avisó, cuándo y con qué fotos. */
conversacion.post('/:id/unir', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const o = await buscarOrden(db, param(c), u);
  if (o.estado !== 'aviso') fail(409, 'Solo se une un aviso que está sin aprobar');
  const b = await readOpBody<'postOrdenesByIdUnir'>(c);
  const otra = await buscarOrden(db, optionalId(b.orden_id, 'Orden') ?? fail(400, 'Elige la orden'), u);
  if (otra.id === o.id) fail(400, 'No se puede unir un aviso a sí mismo');
  if (otra.tipo !== 'correctiva' || !ABIERTAS.includes(otra.estado as Estado) || otra.estado === 'terminada')
    fail(409, 'Solo se une a una avería que sigue abierta');
  if (otra.activo_id !== o.activo_id) {
    const comun = await db
      .prepare(
        `SELECT 1 FROM orden_maquinas WHERE (orden_id = ?1 AND activo_id = ?2) OR (orden_id = ?3 AND activo_id = ?4)`,
      )
      .bind(otra.id, o.activo_id, o.id, otra.activo_id)
      .first();
    if (!comun) fail(409, 'Son de máquinas distintas');
  }
  await db.batch([
    exigir(db, "(SELECT estado FROM ordenes WHERE id = ?) = 'aviso'", o.id),
    exigir(db, '(SELECT estado FROM ordenes WHERE id = ?) = ?', otra.id, otra.estado),
    // Los que ya estaban unidos a este pasan al otro: así no hay cadenas ni vueltas.
    db.prepare('UPDATE ordenes SET duplicada_de = ? WHERE duplicada_de = ?').bind(otra.id, o.id),
    db
      .prepare("UPDATE ordenes SET estado = 'cancelada', duplicada_de = ?, espera_respuesta = NULL WHERE id = ?")
      .bind(otra.id, o.id),
    ...sentenciasPasarVinculos(db, o.id, otra.id),
    // Lo más grave que se sabe se queda en la que sigue.
    ...(o.prioridad < otra.prioridad
      ? [
          db
            .prepare('INSERT INTO orden_prioridades (orden_id, de, a, motivo, usuario_id) VALUES (?, ?, ?, ?, ?)')
            .bind(otra.id, otra.prioridad, o.prioridad, `La del aviso ${o.id}, que es de lo mismo`, u.id),
        ]
      : []),
    db
      .prepare(
        `UPDATE ordenes SET prioridad = MIN(prioridad, ?), maquina_parada = MAX(maquina_parada, ?),
           riesgo = MAX(riesgo, ?) WHERE id = ?`,
      )
      .bind(o.prioridad, o.maquina_parada, o.riesgo, otra.id),
    ...sentenciasPlazos(db, otra.id, await vencimientosLaborales(db, otra.activo_id, otra.creada)),
    sentenciaVolverAServicio(db, o.id, o.activo_id),
    apunteHistorial(db, o.id, u.id, 'aviso', 'cancelada', `Repetido: sigue en la orden ${otra.id}`),
    ...(o.solicitante_id === null
      ? []
      : sentenciasNotificar(db, {
          para: [o.solicitante_id],
          tipo: 'conversacion',
          texto: `Tu aviso ${o.id} (${o.activo_codigo}) ya estaba avisado. Te diremos cuándo se arregla`,
          enlace: `/ordenes/${o.id}`,
          salvo: u.id,
        })),
  ]);
  await aplicarPausas(db, otra.id);
  return reply<'postOrdenesByIdUnir'>(c, { ok: true });
});

/** Quienes avisaron de una avería: la persona de la orden y las de los avisos unidos a ella. */
export async function quienesAvisaron(db: D1Database, o: FilaOrden): Promise<{ usuario: number; orden: number }[]> {
  const { results } = await db
    .prepare(
      `SELECT solicitante_id AS usuario, MIN(id) AS orden FROM ordenes
       WHERE (id = ?1 OR duplicada_de = ?1) AND solicitante_id IS NOT NULL GROUP BY solicitante_id`,
    )
    .bind(o.id)
    .all<{ usuario: number; orden: number }>();
  return results;
}
