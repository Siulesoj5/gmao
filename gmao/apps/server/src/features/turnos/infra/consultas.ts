import type { Tramo } from '../../calendario/domain/calendario.ts';
import { calendarioDe } from '../../calendario/infra/http.ts';
import { diasEntre } from '../../plan/domain/carga.ts';
import { type Asignado, type Jornada, jornada, type Persona } from '../domain/jornada.ts';

/** La jornada de cada persona, día a día, de `desde` a `hasta`. */
export async function jornadas(
  db: D1Database,
  org: number,
  personas: readonly { id: number; horas_semana: number }[],
  desde: string,
  hasta: string,
): Promise<Map<number, Jornada[]>> {
  const ids = JSON.stringify(personas.map((p) => p.id));
  const de = `organizacion_id = ?1 AND x.usuario_id IN (SELECT value FROM json_each(?2))`;
  const [k, [turnos, cambios, ausencias]] = await Promise.all([
    calendarioDe(db, org),
    db.batch<Record<string, unknown>>([
      db
        .prepare(
          `SELECT x.usuario_id, x.desde, x.hasta, x.semana, t.semanas, t.pausa_min, t.festivos
           FROM turno_personas x JOIN turnos t ON t.id = x.turno_id
           WHERE x.${de} AND x.desde <= ?4 AND (x.hasta IS NULL OR x.hasta >= ?3) ORDER BY x.desde`,
        )
        .bind(org, ids, desde, hasta),
      db
        .prepare(`SELECT x.usuario_id, x.dia, x.tramos FROM turno_cambios x WHERE x.${de} AND x.dia BETWEEN ?3 AND ?4`)
        .bind(org, ids, desde, hasta),
      db
        .prepare(
          // Sin horas, no está en todo el día. Un curso sin horas puestas no quita ninguna.
          `SELECT x.usuario_id, x.desde, x.hasta, NULL AS horas FROM ausencias x
             WHERE x.${de} AND x.desde <= ?4 AND x.hasta >= ?3
           UNION ALL SELECT x.usuario_id, x.dia, x.dia, x.horas FROM actividades x
             WHERE x.${de} AND x.dia BETWEEN ?3 AND ?4
           UNION ALL SELECT x.usuario_id, f.desde, f.hasta, f.horas FROM formaciones f
             JOIN formacion_personas x ON x.formacion_id = f.id
             WHERE f.${de} AND f.desde <= ?4 AND f.hasta >= ?3 AND f.horas IS NOT NULL AND x.resultado <> 'no_fue'`,
        )
        .bind(org, ids, desde, hasta),
    ]),
  ]);
  const deQuien = <T>(l: { results: unknown[] } | undefined, id: number) =>
    ((l?.results ?? []) as (T & { usuario_id: number })[]).filter((x) => x.usuario_id === id);
  const dias = diasEntre(desde, hasta);
  return new Map(
    personas.map((p) => {
      const fuera = deQuien<{ desde: string; hasta: string; horas: number | null }>(ausencias, p.id);
      const x: Persona = {
        horas_semana: p.horas_semana,
        turnos: deQuien<Omit<Asignado, 'semanas'> & { semanas: string }>(turnos, p.id).map((t) => ({
          ...t,
          semanas: JSON.parse(t.semanas) as Asignado['semanas'],
        })),
        cambios: deQuien<{ dia: string; tramos: string }>(cambios, p.id).map((c) => ({
          dia: c.dia,
          tramos: JSON.parse(c.tramos) as Tramo[],
        })),
        ausencias: fuera.filter((a) => a.horas === null),
        ocupaciones: fuera.flatMap((a) => (a.horas === null ? [] : [{ ...a, horas: a.horas }])),
      };
      return [p.id, dias.map((d) => jornada(x, k, d))];
    }),
  );
}
