import type { Notificacion } from '../../notificaciones/infra/notificar.ts';

/** El día de mirar si una orden acordada con condición ya está lista, a quien lo sigue. Vale el último acuerdo. */
export async function avisosDeCompromisos(db: D1Database, hoy: string): Promise<Notificacion[]> {
  const { results } = await db
    .prepare(
      `SELECT x.semana_id, x.orden_id, x.responsable_id, x.fecha, x.riesgo, s.organizacion_id, a.codigo
       FROM semana_ordenes x JOIN semanas_acordadas s ON s.id = x.semana_id
         JOIN ordenes o ON o.id = x.orden_id JOIN activos a ON a.id = o.activo_id
       WHERE x.control <= ?1 AND x.fecha >= ?1 AND x.responsable_id IS NOT NULL
         AND o.estado IN ('pendiente', 'asignada', 'en_espera')
         AND s.id = (SELECT MAX(z.id) FROM semanas_acordadas z
           WHERE z.organizacion_id = s.organizacion_id AND z.lunes = s.lunes)
       LIMIT 5000`,
    )
    .bind(hoy)
    .all<{
      semana_id: number;
      orden_id: number;
      responsable_id: number;
      fecha: string;
      riesgo: string;
      organizacion_id: number;
      codigo: string;
    }>();
  return results.map((x) => ({
    ...{ para: [x.responsable_id], organizacion: x.organizacion_id, tipo: 'accion' },
    texto: `Hoy toca mirar si la orden ${x.orden_id} (${x.codigo}) ya se puede hacer el ${x.fecha.split('-').reverse().join('/')}. Si no: ${x.riesgo}`,
    enlace: `/ordenes/${x.orden_id}`,
    clave: `compromiso:${x.semana_id}:${x.orden_id}`,
  }));
}
