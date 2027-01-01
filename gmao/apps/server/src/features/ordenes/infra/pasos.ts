import { fail } from '../../../shared/errors.ts';
import { leerOpciones, queToca, type TipoPaso } from '../../gamas/domain/pasos.ts';
import type { ResultadoTarea } from '../domain/trabajo.ts';

/** Cuántas fotos tiene el paso `t`. */
export const FOTOS_PASO = "(SELECT COUNT(*) FROM adjuntos f WHERE f.tarea_id = t.id AND f.tipo LIKE 'image/%')";

/** Los pasos de una orden con lo contestado, para saber cuáles tocan y qué falta. */
export async function pasosDe(db: D1Database, ordenId: number) {
  const { results } = await db
    .prepare(
      `SELECT t.id, t.posicion, t.texto, t.tipo, t.unidad, t.minimo, t.maximo, t.exige_aparato, t.opcional, t.exige_foto, t.opciones,
         t.si_paso, t.si_es, t.resultado, t.respuesta, ${FOTOS_PASO} AS fotos
       FROM orden_tareas t WHERE t.orden_id = ? ORDER BY t.posicion, t.id`,
    )
    .bind(ordenId)
    .all<{
      id: number;
      posicion: number;
      texto: string;
      tipo: TipoPaso;
      unidad: string;
      minimo: number | null;
      maximo: number | null;
      exige_aparato: 0 | 1;
      opcional: 0 | 1;
      exige_foto: 0 | 1;
      opciones: string;
      si_paso: number | null;
      si_es: string;
      resultado: ResultadoTarea;
      respuesta: string;
      fotos: number;
    }>();
  return results.map((t) => ({ ...t, opciones: leerOpciones(t.opciones) }));
}
type Paso = Awaited<ReturnType<typeof pasosDe>>[number];

/** No se termina sin los pasos obligatorios que tocan, ni sin la foto de los que la piden. */
export function exigirPasosHechos(pasos: readonly Paso[]): void {
  const { tocan } = queToca(pasos);
  const faltan = tocan.filter((t) => !t.resultado && !t.opcional).length;
  if (faltan)
    fail(
      409,
      faltan === 1 ? 'Falta 1 tarea del checklist por marcar' : `Faltan ${faltan} tareas del checklist por marcar`,
    );
  const sinFoto = tocan.find((t) => t.exige_foto && !t.fotos && ['ok', 'mal'].includes(t.resultado));
  if (sinFoto) fail(409, `Falta la foto de «${sinFoto.texto}»`);
}

/** Los que no han hecho falta quedan como «no aplica». Lo que se hubiera contestado antes de cambiar de idea, se quita. */
export const sentenciaNoTocan = (db: D1Database, pasos: readonly Paso[], usuarioId: number) =>
  db
    .prepare(
      `UPDATE orden_tareas SET resultado = 'na', valor = NULL, respuesta = '', instrumento_id = NULL,
         comentario = 'No hacía falta', usuario_id = ?, hecho = datetime('now') WHERE id IN (SELECT value FROM json_each(?))`,
    )
    .bind(usuarioId, JSON.stringify(queToca(pasos).descartados.map((p) => p.id)));
