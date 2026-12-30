import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { optionalInteger, optionalText, param } from '../../../shared/http.ts';
import { MATRIZ_INICIAL, matrizANumeros, pideMotivo, prioridadSugerida } from '../../atencion/domain/politica.ts';
import { politicaDe } from '../../atencion/infra/http.ts';
import { CUMPLIDO, sentenciasPlazos, vencimientosLaborales } from '../../atencion/infra/plazos.ts';
import { puedeVer } from './acceso.ts';
import { buscarOrden, type FilaOrden } from './d1-repo.ts';

/** La prioridad de una orden, de qué sale y los plazos que lleva. Se monta en /api/ordenes. */
export const prioridad = new Hono<AppEnv>();

const evaluacion = async (db: D1Database, id: number) =>
  (await db
    .prepare('SELECT gravedad, urgencia FROM ordenes WHERE id = ?')
    .bind(id)
    .first<{ gravedad: number | null; urgencia: number | null }>())!;

/** Lo que cambia la prioridad: la orden, su apunte y sus plazos. Pide el motivo si hace falta. */
export async function sentenciasPrioridad(
  db: D1Database,
  o: FilaOrden,
  u: { id: number; org: number },
  nueva: { prioridad: number; riesgo?: boolean; gravedad?: number | null; urgencia?: number | null; motivo: string },
): Promise<D1PreparedStatement[]> {
  const e = await evaluacion(db, o.id);
  const gravedad = nueva.gravedad === undefined ? e.gravedad : nueva.gravedad;
  const urgencia = nueva.urgencia === undefined ? e.urgencia : nueva.urgencia;
  const riesgo = nueva.riesgo ?? Boolean(o.riesgo);
  const sugerida = prioridadSugerida((await politicaDe(db, u.org))?.matriz ?? MATRIZ_INICIAL, gravedad, urgencia);
  const antes = { prioridad: o.prioridad, riesgo: Boolean(o.riesgo) };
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

prioridad.get('/:id/prioridad', async (c) => {
  const db = c.env.DB;
  const o = await buscarOrden(db, param(c), c.get('user'));
  if (!(await puedeVer(c, o))) fail(404, 'Esa orden no existe');
  type R = { hito: 'revisar' | 'empezar' | 'resolver'; prioridad: number };
  const [e, politica, plazos, cambios] = await Promise.all([
    evaluacion(db, o.id),
    politicaDe(db, orgDe(c.get('user'))),
    db
      .prepare(
        `SELECT h.id, h.hito, h.prioridad, h.vence, h.sustituido, ${CUMPLIDO} AS cumplido,
           COALESCE(h.sustituido, ${CUMPLIDO},
             CASE WHEN o.estado = 'cancelada' THEN h.vence ELSE datetime('now') END) > h.vence AS tarde
         FROM orden_plazos h JOIN ordenes o ON o.id = h.orden_id WHERE o.id = ? ORDER BY h.id`,
      )
      .bind(o.id)
      .all<R & { id: number; vence: string; sustituido: string | null; cumplido: string | null; tarde: 0 | 1 }>(),
    db
      .prepare(
        `SELECT x.id, x.de, x.a, x.motivo, x.creado, u.nombre AS usuario FROM orden_prioridades x
         LEFT JOIN usuarios u ON u.id = x.usuario_id WHERE x.orden_id = ? ORDER BY x.id`,
      )
      .bind(o.id)
      .all<{ id: number; de: number; a: number; motivo: string; creado: string; usuario: string | null }>(),
  ]);
  return reply<'getOrdenesByIdPrioridad'>(c, {
    ...e,
    matriz: matrizANumeros(politica?.matriz ?? MATRIZ_INICIAL),
    // Un plazo cambiado antes de pasarse no dice nada: solo se enseña el que se incumplió.
    plazos: plazos.results.filter((p) => p.sustituido === null || p.tarde),
    cambios: cambios.results,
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
    await sentenciasPrioridad(
      db,
      o,
      { id: u.id, org: orgDe(u) },
      {
        prioridad: optionalInteger(b.prioridad, 'Prioridad', 1, 4) ?? fail(400, 'Elige la prioridad'),
        riesgo: averia && Boolean(b.riesgo),
        gravedad: averia ? optionalInteger(b.gravedad, 'Gravedad', 1, 4) : null,
        urgencia: averia ? optionalInteger(b.urgencia, 'Urgencia', 1, 4) : null,
        motivo: optionalText(b.motivo, 300),
      },
    ),
  );
  return reply<'putOrdenesByIdPrioridad'>(c, { ok: true });
});
