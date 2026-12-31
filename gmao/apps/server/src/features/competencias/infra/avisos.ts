import type { Notificacion } from '../../notificaciones/infra/notificar.ts';
import { VIGENTE } from './consultas.ts';

const DIAS_REVISAR = 30;
const DIAS_FORMACION = 7;
const mas = (hoy: string, n: number) => new Date(Date.parse(hoy) + n * 86_400_000).toISOString().slice(0, 10);

/** Niveles que toca revisar y formación que empieza pronto. */
export async function avisosDeCompetencias(db: D1Database, hoy: string): Promise<Notificacion[]> {
  const [revisar, cursos] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT e.id, e.revisar, k.nombre, k.organizacion_id, u.nombre AS persona
         FROM competencia_evaluaciones e JOIN competencias k ON k.id = e.competencia_id AND k.activa = 1
         JOIN usuarios u ON u.id = e.usuario_id AND u.activo = 1
         WHERE e.retirada IS NULL AND e.revisar <= ? AND e.id = ${VIGENTE('e.competencia_id', 'e.usuario_id')}
           AND EXISTS (SELECT 1 FROM relaciones r WHERE r.usuario_id = u.id AND r.organizacion_id = k.organizacion_id
             AND r.estado = 'activa' AND (r.hasta IS NULL OR r.hasta > datetime('now'))) LIMIT 5000`,
      )
      .bind(mas(hoy, DIAS_REVISAR)),
    db
      .prepare(
        `SELECT f.id, f.nombre, f.desde, p.usuario_id FROM formaciones f JOIN formacion_personas p ON p.formacion_id = f.id
         WHERE p.resultado = 'apuntada' AND f.desde BETWEEN ? AND ? LIMIT 5000`,
      )
      .bind(hoy, mas(hoy, DIAS_FORMACION)),
  ]);
  type R = { id: number; revisar: string; nombre: string; organizacion_id: number; persona: string };
  type C = { id: number; nombre: string; desde: string; usuario_id: number };
  return [
    ...(revisar!.results as unknown as R[]).map((x) => ({
      ...{ organizacion: x.organizacion_id, tipo: 'plan' as const, para: 'ordenes.planificar' as const },
      texto: `${x.persona}: toca revisar si sigue sabiendo «${x.nombre}» (${x.revisar})`.slice(0, 300),
      ...{ enlace: '/competencias', clave: `competencia:${x.id}:${x.revisar}` },
    })),
    ...(cursos!.results as unknown as C[]).map((x) => ({
      ...{ tipo: 'plan' as const, para: [x.usuario_id], enlace: '/cuenta' },
      texto: `El ${x.desde} empieza tu formación «${x.nombre}»`,
      clave: `formacion:${x.id}:${x.desde}`,
    })),
  ];
}
