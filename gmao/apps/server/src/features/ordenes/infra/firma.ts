import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { tiene } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalText, param } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { queToca } from '../../gamas/domain/pasos.ts';
import { puedeVer } from './acceso.ts';
import { buscarOrden, esAyudante } from './d1-repo.ts';
import { pasosDe } from './pasos.ts';

/** Firmar un paso de la orden: dar por bueno lo de antes, o decir qué no está bien. Se monta en /api/ordenes. */
export const firma = new Hono<AppEnv>();

const FIRMAN = ['ordenes.avisar', 'ordenes.ejecutar', 'ordenes.planificar'] as const;

/**
 * Firma quien ha entrado, con su nombre. Puede ser quien usa la máquina, no hace falta que trabaje en la orden. Lo que
 * se firma es lo que había: si luego cambia un paso anterior, la firma se quita (ver `sentenciaQuitarFirmas`).
 */
firma.post('/:id/tareas/:tarea/firma', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  if (!FIRMAN.some((p) => tiene(u, p))) fail(403, 'No tienes permiso para esto');
  const o = await buscarOrden(db, param(c), u);
  if (!(await puedeVer(c, o))) fail(404, 'Esa orden no existe');
  if (o.estado !== 'en_curso') fail(409, 'Se firma con la orden en curso');
  const pasos = await pasosDe(db, o.id);
  const t = pasos.find((x) => x.id === param(c, 'tarea'));
  if (t?.tipo !== 'firma') fail(404, 'Ese paso no es de firmar');
  const b = await readOpBody<'postOrdenesByIdTareasByTareaFirma'>(c);
  const de = 'SELECT 1 FROM orden_tareas WHERE id = ? AND usuario_id';
  if (b.quitar === true) {
    if (!t.resultado) fail(409, 'No está firmado');
    if (!(await db.prepare(`${de} = ?`).bind(t.id, u.id).first())) fail(403, 'Una firma solo la quita quien la puso');
    await db.batch([
      exigir(db, "(SELECT estado FROM ordenes WHERE id = ?) = 'en_curso'", o.id),
      db
        .prepare(
          `UPDATE orden_tareas SET resultado = '', respuesta = '', usuario_id = NULL, hecho = NULL,
             queda = CASE queda WHEN 'orden' THEN queda ELSE '' END WHERE id = ?`,
        )
        .bind(t.id),
    ]);
    return reply<'postOrdenesByIdTareasByTareaFirma'>(c, { ok: true });
  }
  if (t.resultado) fail(409, 'Ya está firmado');
  if (t.firma_otro && (o.asignado_id === u.id || (await esAyudante(db, o.id, u.id))))
    fail(403, 'Lo tiene que firmar otra persona, no quien hace el trabajo');
  const { tocan } = queToca(pasos);
  if (!tocan.includes(t)) fail(409, 'Con lo que se ha contestado antes, ese paso no hay que firmarlo');
  const falta = tocan.find((x) => x.posicion < t.posicion && !x.resultado && !x.opcional);
  if (falta) fail(409, `Antes de firmar falta «${falta.texto}»`);
  const nota = optionalText(b.nota, 500);
  if (typeof b.conforme !== 'boolean') fail(400, 'Di si está bien o no');
  if (!b.conforme && !nota) fail(400, 'Di qué no está bien');
  // Entre que se leen los pasos y se firma, alguien puede haber cambiado uno.
  const visto = JSON.stringify(pasos.map((p) => [p.id, p.resultado, p.respuesta]));
  await db.batch([
    exigir(
      db,
      `(SELECT estado FROM ordenes WHERE id = ?1) = 'en_curso' AND NOT EXISTS (SELECT 1 FROM json_each(?2) j
         JOIN orden_tareas x ON x.id = j.value->>0 WHERE x.resultado <> j.value->>1 OR x.respuesta <> j.value->>2)`,
      ...[o.id, visto],
    ),
    db
      .prepare('UPDATE orden_tareas SET resultado = ?, respuesta = ?, usuario_id = ?, hecho = ? WHERE id = ?')
      .bind(
        b.conforme ? 'ok' : 'mal',
        `${b.conforme ? 'Conforme' : 'No conforme'}${nota ? `: ${nota}` : ''}`,
        ...[u.id, nowStamp(), t.id],
      ),
  ]);
  return reply<'postOrdenesByIdTareasByTareaFirma'>(c, { ok: true });
});
