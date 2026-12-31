import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalDate, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { comprobarPersona } from '../../mejora/infra/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { lunesDe } from '../../plan/domain/semana.ts';
import { puedeVer, trabajaEn } from './acceso.ts';
import { buscarOrden, type FilaOrden } from './d1-repo.ts';

/** Los cambios de día de una orden y lo que la frena (ADR 0091). Se monta en /api/ordenes. */
export const fechas = new Hono<AppEnv>();

const QUE_FRENA = ['material', 'gente', 'maquina', 'externo', 'documentos', 'seguridad', 'otro'] as const;
const ABIERTA = ['pendiente', 'asignada', 'en_curso', 'en_espera'];

/** Los lunes de las semanas acordadas que no han acabado, de la organización. */
export async function semanasAcordadas(db: D1Database, org: number): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT DISTINCT lunes FROM semanas_acordadas
       WHERE organizacion_id = ? AND date(lunes, '+6 days') >= date('now') ORDER BY lunes`,
    )
    .bind(org)
    .all<{ lunes: string }>();
  return results.map((f) => f.lunes);
}

/** Si alguno de esos días cae en una semana acordada, hace falta un motivo. Devuelve si es así. */
export async function exigirMotivo(
  db: D1Database,
  org: number,
  dias: readonly (string | null)[],
  motivo: string,
): Promise<boolean> {
  const acordadas = await semanasAcordadas(db, org);
  const fija = dias.some((f) => f !== null && acordadas.includes(lunesDe(f)));
  if (fija && !motivo) fail(400, 'Esa semana ya está acordada: elige por qué se cambia');
  if (motivo && !(await db.prepare('SELECT 1 FROM motivos_fecha WHERE codigo = ? AND activo = 1').bind(motivo).first()))
    fail(400, 'Ese motivo no existe');
  return fija;
}

/**
 * Lo que acompaña a un cambio de día o de persona: el apunte y, si la semana está acordada, el aviso a quien la tiene.
 * En una semana acordada pide el motivo.
 */
export async function sentenciasCambioFecha(
  c: Context<AppEnv>,
  o: FilaOrden,
  nuevo: { fecha: string | null; persona: number | null; motivo: string; nota: string },
): Promise<D1PreparedStatement[]> {
  if (nuevo.fecha === o.fecha_programada && nuevo.persona === o.asignado_id) return [];
  const db = c.env.DB;
  const u = c.get('user');
  const fija = await exigirMotivo(db, orgDe(u), [o.fecha_programada, nuevo.fecha], nuevo.motivo);
  const dia = (f: string | null) => (f ? `el ${f.split('-').reverse().join('/')}` : 'sin día');
  return [
    exigir(
      db,
      'EXISTS (SELECT 1 FROM ordenes WHERE id = ? AND fecha_programada IS ? AND asignado_id IS ?)',
      ...[o.id, o.fecha_programada, o.asignado_id],
    ),
    db
      .prepare(
        `INSERT INTO orden_fechas (orden_id, de, a, de_persona_id, a_persona_id, motivo, nota, usuario_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        ...[o.id, o.fecha_programada, nuevo.fecha, o.asignado_id, nuevo.persona, nuevo.motivo || null, nuevo.nota],
        u.id,
      ),
    ...(fija && nuevo.persona && nuevo.persona === o.asignado_id
      ? sentenciasNotificar(db, {
          para: [nuevo.persona],
          organizacion: orgDe(u),
          tipo: 'asignada',
          texto: `La orden ${o.id} (${o.activo_codigo}) cambia de día: estaba ${dia(o.fecha_programada)} y pasa a ${nuevo.fecha ? dia(nuevo.fecha).replace('el ', 'estar el ') : 'estar sin día'}`,
          enlace: `/ordenes/${o.id}`,
          salvo: u.id,
        })
      : []),
  ];
}

fechas.get('/:id/fechas', async (c) => {
  const db = c.env.DB;
  const o = await buscarOrden(db, param(c), c.get('user'));
  if (!(await puedeVer(c, o))) fail(404, 'Esa orden no existe');
  const [cambios, frenos, acordadas, trabaja] = await Promise.all([
    db
      .prepare(
        `SELECT x.id, x.de, x.a, p.nombre AS de_persona, q.nombre AS a_persona, m.nombre AS motivo, x.nota,
           u.nombre AS usuario, x.creado
         FROM orden_fechas x LEFT JOIN usuarios p ON p.id = x.de_persona_id LEFT JOIN usuarios q ON q.id = x.a_persona_id
           LEFT JOIN motivos_fecha m ON m.codigo = x.motivo LEFT JOIN usuarios u ON u.id = x.usuario_id
         WHERE x.orden_id = ? ORDER BY x.id DESC LIMIT 100`,
      )
      .bind(o.id)
      .all<{
        id: number;
        de: string | null;
        a: string | null;
        de_persona: string | null;
        a_persona: string | null;
        motivo: string | null;
        nota: string;
        usuario: string | null;
        creado: string;
      }>(),
    db
      .prepare(
        `SELECT x.id, x.que, x.detalle, r.nombre AS responsable, x.previsto, u.nombre AS usuario, x.creado, x.resuelto
         FROM orden_frenos x LEFT JOIN usuarios r ON r.id = x.responsable_id LEFT JOIN usuarios u ON u.id = x.usuario_id
         WHERE x.orden_id = ? ORDER BY x.resuelto IS NOT NULL, x.id DESC LIMIT 100`,
      )
      .bind(o.id)
      .all<{
        id: number;
        que: (typeof QUE_FRENA)[number];
        detalle: string;
        responsable: string | null;
        previsto: string | null;
        usuario: string | null;
        creado: string;
        resuelto: string | null;
      }>(),
    semanasAcordadas(db, orgDe(c.get('user'))),
    trabajaEn(c, o),
  ]);
  return reply<'getOrdenesByIdFechas'>(c, {
    cambios: cambios.results,
    frenos: frenos.results,
    acordadas,
    puede_frenar: trabaja && ABIERTA.includes(o.estado),
  });
});

/** Quien trabaja en la orden dice qué impide hacerla. */
fechas.post('/:id/frenos', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const o = await buscarOrden(db, param(c), u);
  if (!(await trabajaEn(c, o))) fail(403, 'No tienes permiso para esto');
  if (!ABIERTA.includes(o.estado)) fail(409, 'La orden ya no está abierta');
  const b = await readOpBody<'postOrdenesByIdFrenos'>(c);
  const responsable = optionalId(b.responsable_id, 'Quién lo mueve');
  await comprobarPersona(db, responsable, orgDe(u));
  const detalle = text(b.detalle, 'qué pasa', 300);
  await db.batch([
    db
      .prepare(
        'INSERT INTO orden_frenos (orden_id, que, detalle, responsable_id, previsto, usuario_id) VALUES (?, ?, ?, ?, ?, ?)',
      )
      .bind(
        ...[o.id, oneOf(b.que, QUE_FRENA, 'Qué falta'), detalle, responsable],
        ...[optionalDate(b.previsto, 'Para cuándo'), u.id],
      ),
    ...(responsable
      ? sentenciasNotificar(db, {
          para: [responsable],
          organizacion: orgDe(u),
          tipo: 'accion',
          texto: `Cuentan contigo para que la orden ${o.id} (${o.activo_codigo}) se pueda hacer: ${detalle}`,
          enlace: `/ordenes/${o.id}`,
          salvo: u.id,
        })
      : []),
  ]);
  return reply<'postOrdenesByIdFrenos'>(c, { ok: true }, 201);
});

fechas.post('/:id/frenos/:freno/resolver', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const o = await buscarOrden(db, param(c), u);
  const f = await db
    .prepare('SELECT responsable_id, resuelto FROM orden_frenos WHERE id = ? AND orden_id = ?')
    .bind(param(c, 'freno'), o.id)
    .first<{ responsable_id: number | null; resuelto: string | null }>();
  if (f?.responsable_id !== u.id && !(await trabajaEn(c, o))) fail(403, 'No tienes permiso para esto');
  if (!f) fail(404, 'Eso no existe');
  if (f.resuelto) fail(409, 'Ya estaba resuelto');
  await db
    .prepare('UPDATE orden_frenos SET resuelto = ?, resuelto_por_id = ? WHERE id = ? AND resuelto IS NULL')
    .bind(nowStamp(), u.id, param(c, 'freno'))
    .run();
  return reply<'postOrdenesByIdFrenosByFrenoResolver'>(c, { ok: true });
});

/** Lo que llega del formulario sobre el cambio. */
export const leerMotivo = (b: { motivo?: unknown; nota?: unknown }) => ({
  motivo: optionalText(b.motivo, 20),
  nota: optionalText(b.nota, 300),
});
