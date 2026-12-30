import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import type { Notificacion } from '../../notificaciones/infra/notificar.ts';
import { lectorDeAjustes } from '../../organizaciones/infra/ajustes.ts';

interface Tarde {
  tipo: 'no_conformidad' | 'accion' | 'auditoria' | 'proyecto' | 'amfe' | 'autoevaluacion';
  id: number;
  titulo: string;
  organizacion_id: number;
  responsable_id: number | null;
  fecha: string;
  enlace: string;
}
const QUE = {
  no_conformidad: 'La no conformidad',
  accion: 'La acción',
  auditoria: 'La auditoría',
  proyecto: 'El proyecto de mejora',
  amfe: 'La revisión del AMFE',
  autoevaluacion: 'La autoevaluación',
} as const;

/**
 * Lo de calidad que se pasa de fecha. A quien lo lleva ya se le avisa el primer día; si pasan los días que diga la
 * organización, también a quien planifica. Una vez por cada fecha: si se cambia, se vuelve a contar.
 */
export async function avisosDeCalidad(db: D1Database, hoy: string): Promise<Notificacion[]> {
  const [tarde, condiciones] = await Promise.all([
    db
      .prepare(
        `SELECT 'no_conformidad' AS tipo, id, titulo, organizacion_id, responsable_id, fecha_objetivo AS fecha,
           '/no-conformidades/' || id AS enlace FROM no_conformidades WHERE estado = 'abierta' AND fecha_objetivo < ?1
         UNION ALL SELECT 'accion', id, titulo, organizacion_id, responsable_id, fecha_limite,
           CASE WHEN no_conformidad_id IS NOT NULL THEN '/no-conformidades/' || no_conformidad_id
             WHEN proyecto_id IS NOT NULL THEN '/proyectos/' || proyecto_id
             WHEN amfe_fila_id IS NOT NULL THEN '/amfe/' || (SELECT amfe_id FROM amfe_filas f WHERE f.id = amfe_fila_id)
             WHEN autoevaluacion_id IS NOT NULL THEN '/autoevaluacion/' || autoevaluacion_id ELSE '/mejora?pestana=acciones' END
         FROM acciones WHERE estado IN ('pendiente', 'en_curso') AND fecha_limite < ?1
         UNION ALL SELECT 'auditoria', id, titulo, organizacion_id, auditor_id, fecha, '/auditorias/' || id
         FROM calidad_auditorias WHERE estado = 'planificada' AND fecha < ?1
         UNION ALL SELECT 'proyecto', id, titulo, organizacion_id, responsable_id, fecha_limite, '/proyectos/' || id
         FROM proyectos_mejora WHERE estado = 'abierto' AND fecha_limite < ?1
         UNION ALL SELECT 'amfe', id, titulo, organizacion_id, responsable_id, revisar, '/amfe/' || id
         FROM amfes WHERE retirado = 0 AND revisar < ?1
         UNION ALL SELECT 'autoevaluacion', id, titulo, organizacion_id, responsable_id, fecha_limite, '/autoevaluacion/' || id
         FROM autoevaluaciones WHERE estado IN ('abierta', 'consenso') AND fecha_limite < ?1`,
      )
      .bind(hoy)
      .all<Tarde>(),
    db
      .prepare(
        `SELECT v.id, v.organizacion_id, v.proveedor_id, v.plazo, p.nombre FROM valoraciones v
         JOIN proveedores p ON p.id = v.proveedor_id
         WHERE v.estado = 'aprobada' AND v.recomendacion <> 'mantener' AND v.plazo < ?
           AND NOT EXISTS (SELECT 1 FROM valoraciones w WHERE w.proveedor_id = v.proveedor_id AND w.para = v.para
             AND w.organizacion_id = v.organizacion_id AND w.estado = 'aprobada' AND w.id > v.id)`,
      )
      .bind(hoy)
      .all<{ id: number; organizacion_id: number; proveedor_id: number; plazo: string; nombre: string }>(),
  ]);
  const ns: Notificacion[] = condiciones.results.map((v) => ({
    ...{ para: 'ordenes.planificar', organizacion: v.organizacion_id, tipo: 'contrato' },
    texto: `${v.nombre} tenía hasta el ${v.plazo} para cumplir lo que se le pidió`,
    ...{ enlace: `/proveedores/${v.proveedor_id}`, clave: `valoracion:${v.id}:${v.plazo}` },
  }));
  if (!tarde.results.length) return ns;
  const ajustes = await lectorDeAjustes(db);
  const dias = new Map<number, number>();
  for (const x of tarde.results) {
    if (x.tipo === 'proyecto' || x.tipo === 'amfe' || x.tipo === 'autoevaluacion')
      ns.push({
        ...{ para: x.responsable_id ? [x.responsable_id] : 'ordenes.planificar', organizacion: x.organizacion_id },
        ...{ tipo: 'accion', texto: `${QUE[x.tipo]} «${x.titulo}» tenía que estar el ${x.fecha}` },
        ...{ enlace: x.enlace, clave: `${x.tipo}:${x.id}:${x.fecha}` },
      });
    let n = dias.get(x.organizacion_id);
    if (n === undefined) dias.set(x.organizacion_id, (n = Number(ajustes(x.organizacion_id).dias_escalar_calidad)));
    if (n === 0 || x.fecha > sumarDias(hoy, -n)) continue;
    ns.push({
      ...{ para: 'ordenes.planificar', organizacion: x.organizacion_id, tipo: 'accion' },
      ...(x.responsable_id ? { salvo: x.responsable_id } : {}),
      texto: `${QUE[x.tipo]} «${x.titulo}» lleva ${n} ${n === 1 ? 'día' : 'días'} o más de retraso`,
      ...{ enlace: x.enlace, clave: `retraso:${x.tipo}:${x.id}:${x.fecha}` },
    });
  }
  return ns;
}
