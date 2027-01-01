import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { optionalInteger, optionalText, param } from '../../../shared/http.ts';
import { MATRIZ_INICIAL, matrizANumeros, pideMotivo, prioridadSugerida } from '../../atencion/domain/politica.ts';
import { politicaDe } from '../../atencion/infra/http.ts';
import {
  aplicarPausas,
  CUMPLIDO,
  EN_PAUSA,
  sentenciasPlazos,
  vencimientosLaborales,
} from '../../atencion/infra/plazos.ts';
import { puedeVer } from './acceso.ts';
import { buscarOrden, type FilaOrden } from './d1-repo.ts';

/** La prioridad de una orden, de qué sale y los plazos que lleva. Se monta en /api/ordenes. */
export const prioridad = new Hono<AppEnv>();

const evaluacion = async (db: D1Database, id: number) =>
  (await db
    .prepare('SELECT gravedad, urgencia FROM ordenes WHERE id = ?')
    .bind(id)
    .first<{ gravedad: number | null; urgencia: number | null }>())!;

/** La prioridad que como poco lleva una avería de esa máquina, si es crítica y la organización lo ha puesto. */
export async function topeDe(db: D1Database, activo: number, tope: number | null): Promise<number | null> {
  if (tope === null) return null;
  const a = await db.prepare("SELECT 1 FROM activos WHERE id = ? AND criticidad = 'A'").bind(activo).first();
  return a ? tope : null;
}

/** Quién cambia la prioridad, para `sentenciasPrioridad`. */
export const quien = (u: SessionUser) => ({
  ...{ id: u.id, org: orgDe(u), quita_peligro: tiene(u, 'ordenes.quitar_peligro') },
});

/** Lo que cambia la prioridad: la orden, su apunte y sus plazos. Pide el motivo si hace falta. */
export async function sentenciasPrioridad(
  db: D1Database,
  o: FilaOrden,
  u: { id: number; org: number; quita_peligro: boolean },
  nueva: { prioridad: number; riesgo?: boolean; gravedad?: number | null; urgencia?: number | null; motivo: string },
): Promise<D1PreparedStatement[]> {
  const e = await evaluacion(db, o.id);
  const gravedad = nueva.gravedad === undefined ? e.gravedad : nueva.gravedad;
  const urgencia = nueva.urgencia === undefined ? e.urgencia : nueva.urgencia;
  const riesgo = nueva.riesgo ?? Boolean(o.riesgo);
  const p = await politicaDe(db, u.org);
  const tope = await topeDe(db, o.activo_id, p?.tope_a ?? null);
  const sugerida = prioridadSugerida(p?.matriz ?? MATRIZ_INICIAL, gravedad, urgencia, tope);
  const antes = { prioridad: o.prioridad, riesgo: Boolean(o.riesgo) };
  if (antes.riesgo && (!riesgo || nueva.prioridad > antes.prioridad) && !u.quita_peligro)
    fail(403, 'No tienes permiso para quitar un peligro ni para bajar su prioridad');
  if (!nueva.motivo && pideMotivo(antes, { prioridad: nueva.prioridad, riesgo }, sugerida))
    fail(400, 'Explica por qué se cambia la prioridad. Se hace en la orden, en «Prioridad y plazos»');
  const cambia = nueva.prioridad !== o.prioridad || riesgo !== antes.riesgo;
  return [
    exigir(db, '(SELECT prioridad FROM ordenes WHERE id = ?) = ?', o.id, o.prioridad),
    db
      .prepare('UPDATE ordenes SET prioridad = ?, riesgo = ?, gravedad = ?, urgencia = ? WHERE id = ?')
      .bind(nueva.prioridad, riesgo ? 1 : 0, gravedad, urgencia, o.id),
    ...(cambia
      ? [
          db
            .prepare('INSERT INTO orden_prioridades (orden_id, de, a, motivo, usuario_id) VALUES (?, ?, ?, ?, ?)')
            .bind(o.id, o.prioridad, nueva.prioridad, nueva.motivo, u.id),
          ...sentenciasPlazos(db, o.id, await vencimientosLaborales(db, o.activo_id, o.creada)),
        ]
      : []),
  ];
}

/** Lo último que se dijo de cómo planificar una orden. Sin prioridad, va con la suya. */
const paraPlanificar = (db: D1Database, orden: number) =>
  db
    .prepare(
      `SELECT t.prioridad, COALESCE(m.nombre, '') AS motivo, t.nota, u.nombre AS usuario, t.creado FROM orden_turnos t
       LEFT JOIN motivos_planificar m ON m.codigo = t.motivo LEFT JOIN usuarios u ON u.id = t.usuario_id
       WHERE t.orden_id = ? ORDER BY t.id DESC LIMIT 1`,
    )
    .bind(orden)
    .first<{ prioridad: number | null; motivo: string; nota: string; usuario: string | null; creado: string }>();

prioridad.get('/:id/prioridad', async (c) => {
  const db = c.env.DB;
  const o = await buscarOrden(db, param(c), c.get('user'));
  if (!(await puedeVer(c, o))) fail(404, 'Esa orden no existe');
  type R = { hito: 'revisar' | 'empezar' | 'resolver'; prioridad: number };
  const [e, politica, plazos, cambios, planificar] = await Promise.all([
    evaluacion(db, o.id),
    politicaDe(db, orgDe(c.get('user'))),
    db
      .prepare(
        `SELECT h.id, h.hito, h.prioridad, h.vence, h.sin_pausas, h.sustituido, ${CUMPLIDO} AS cumplido,
           (h.sustituido IS NULL AND ${EN_PAUSA}) AS parado,
           COALESCE(h.sustituido, ${CUMPLIDO},
             CASE WHEN o.estado = 'cancelada' OR ${EN_PAUSA} THEN h.vence ELSE datetime('now') END) > h.vence AS tarde
         FROM orden_plazos h JOIN ordenes o ON o.id = h.orden_id WHERE o.id = ? ORDER BY h.id`,
      )
      .bind(o.id)
      .all<
        R & {
          id: number;
          vence: string;
          sin_pausas: string | null;
          sustituido: string | null;
          cumplido: string | null;
          parado: 0 | 1;
          tarde: 0 | 1;
        }
      >(),
    db
      .prepare(
        `SELECT x.id, x.de, x.a, x.motivo, x.creado, u.nombre AS usuario FROM orden_prioridades x
         LEFT JOIN usuarios u ON u.id = x.usuario_id WHERE x.orden_id = ? ORDER BY x.id`,
      )
      .bind(o.id)
      .all<{ id: number; de: number; a: number; motivo: string; creado: string; usuario: string | null }>(),
    paraPlanificar(db, o.id),
  ]);
  return reply<'getOrdenesByIdPrioridad'>(c, {
    ...e,
    tope: await topeDe(db, o.activo_id, politica?.tope_a ?? null),
    puede_quitar_peligro: tiene(c.get('user'), 'ordenes.quitar_peligro'),
    matriz: matrizANumeros(politica?.matriz ?? MATRIZ_INICIAL),
    // Un plazo cambiado antes de pasarse no dice nada: solo se enseña el que se incumplió.
    plazos: plazos.results.filter((p) => p.sustituido === null || p.tarde),
    cambios: cambios.results,
    planificar: planificar && planificar.prioridad !== null ? { ...planificar, prioridad: planificar.prioridad } : null,
  });
});

/** Quien planifica evalúa la avería y decide la prioridad, también antes de aprobar el aviso. */
prioridad.put('/:id/prioridad', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const o = await buscarOrden(db, param(c), u);
  if (['terminada', 'cerrada', 'cancelada'].includes(o.estado)) fail(409, 'La orden ya está terminada');
  const b = await readOpBody<'putOrdenesByIdPrioridad'>(c);
  const averia = o.tipo === 'correctiva';
  await db.batch(
    await sentenciasPrioridad(db, o, quien(u), {
      prioridad: optionalInteger(b.prioridad, 'Prioridad', 1, 4) ?? fail(400, 'Elige la prioridad'),
      riesgo: averia && Boolean(b.riesgo),
      gravedad: averia ? optionalInteger(b.gravedad, 'Gravedad', 1, 4) : null,
      urgencia: averia ? optionalInteger(b.urgencia, 'Urgencia', 1, 4) : null,
      motivo: optionalText(b.motivo, 300),
    }),
  );
  await aplicarPausas(db, o.id);
  return reply<'putOrdenesByIdPrioridad'>(c, { ok: true });
});

/**
 * Adelanta o retrasa una orden en el plan sin tocar su prioridad: los plazos y los indicadores salen de la suya. Lo que
 * tiene peligro no se puede retrasar.
 */
prioridad.put('/:id/prioridad-plan', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const o = await buscarOrden(db, param(c), u);
  if (!['pendiente', 'asignada', 'en_curso', 'en_espera'].includes(o.estado))
    fail(409, 'Esta orden no está en el plan');
  const b = await readOpBody<'putOrdenesByIdPrioridadPlan'>(c);
  const nueva = optionalInteger(b.prioridad, 'Prioridad', 1, 4);
  const motivo = optionalText(b.motivo, 20);
  const antes = (await paraPlanificar(db, o.id))?.prioridad ?? null;
  if (nueva === antes && nueva === null) fail(409, 'Ya se planifica con su prioridad');
  if (nueva === o.prioridad) fail(400, 'Esa ya es su prioridad');
  if (nueva !== null && nueva > o.prioridad && o.riesgo) fail(409, 'Hay peligro para alguien: no se puede retrasar');
  if (nueva !== null && !motivo) fail(400, 'Elige por qué');
  if (
    motivo &&
    !(await db.prepare('SELECT 1 FROM motivos_planificar WHERE codigo = ? AND activo = 1').bind(motivo).first())
  )
    fail(400, 'Ese motivo no existe');
  await db
    .prepare('INSERT INTO orden_turnos (orden_id, prioridad, motivo, nota, usuario_id) VALUES (?, ?, ?, ?, ?)')
    .bind(o.id, nueva, motivo || null, optionalText(b.nota, 300), u.id)
    .run();
  return reply<'putOrdenesByIdPrioridadPlan'>(c, { ok: true });
});
