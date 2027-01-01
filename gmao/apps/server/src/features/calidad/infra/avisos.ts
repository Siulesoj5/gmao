import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import type { Notificacion } from '../../notificaciones/infra/notificar.ts';
import { lectorDeAjustes } from '../../organizaciones/infra/ajustes.ts';

interface Tarde {
  tipo:
    | 'no_conformidad'
    | 'accion'
    | 'auditoria'
    | 'proyecto'
    | 'amfe'
    | 'autoevaluacion'
    | 'riesgo'
    | 'requisito'
    | 'objetivo'
    | 'revision';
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
  riesgo: 'El repaso del riesgo',
  requisito: 'El repaso del requisito',
  objetivo: 'El objetivo',
  revision: 'La revisión por la dirección',
} as const;

/**
 * Lo de calidad que se pasa de fecha. A quien lo lleva ya se le avisa el primer día; si pasan los días que diga la
 * organización, también a quien planifica. Una vez por cada fecha: si se cambia, se vuelve a contar.
 */
export async function avisosDeCalidad(db: D1Database, hoy: string): Promise<Notificacion[]> {
  // En dos mitades: D1 no deja unir más de cinco SELECT en una consulta.
  const [primera, segunda, condiciones, certificados, obligadas] = await Promise.all([
    db
      .prepare(
        `SELECT 'no_conformidad' AS tipo, id, titulo, organizacion_id, responsable_id, fecha_objetivo AS fecha,
           '/no-conformidades/' || id AS enlace FROM no_conformidades WHERE estado = 'abierta' AND fecha_objetivo < ?1
         UNION ALL SELECT 'accion', id, titulo, organizacion_id, responsable_id, fecha_limite,
           CASE WHEN no_conformidad_id IS NOT NULL THEN '/no-conformidades/' || no_conformidad_id
             WHEN proyecto_id IS NOT NULL THEN '/proyectos/' || proyecto_id
             WHEN amfe_fila_id IS NOT NULL THEN '/amfe/' || (SELECT amfe_id FROM amfe_filas f WHERE f.id = amfe_fila_id)
             WHEN autoevaluacion_id IS NOT NULL THEN '/autoevaluacion/' || autoevaluacion_id
             WHEN sgc_riesgo_id IS NOT NULL THEN '/sistema-calidad/riesgos/' || sgc_riesgo_id
             WHEN sgc_revision_id IS NOT NULL THEN '/sistema-calidad/revisiones/' || sgc_revision_id
             WHEN externalizacion_id IS NOT NULL THEN '/proveedores/revisiones/' || externalizacion_id ELSE '/mejora?pestana=acciones' END
         FROM acciones WHERE estado IN ('pendiente', 'en_curso') AND fecha_limite < ?1
         UNION ALL SELECT 'auditoria', id, titulo, organizacion_id, auditor_id, fecha, '/auditorias/' || id
         FROM calidad_auditorias WHERE estado = 'planificada' AND fecha < ?1
         UNION ALL SELECT 'proyecto', id, titulo, organizacion_id, responsable_id, fecha_limite, '/proyectos/' || id
         FROM proyectos_mejora WHERE estado = 'abierto' AND fecha_limite < ?1
         UNION ALL SELECT 'amfe', id, titulo, organizacion_id, responsable_id, revisar, '/amfe/' || id
         FROM amfes WHERE retirado = 0 AND revisar < ?1`,
      )
      .bind(hoy)
      .all<Tarde>(),
    db
      .prepare(
        `SELECT 'autoevaluacion' AS tipo, id, titulo, organizacion_id, responsable_id, fecha_limite AS fecha,
           '/autoevaluacion/' || id AS enlace
         FROM autoevaluaciones WHERE estado IN ('abierta', 'consenso') AND fecha_limite < ?1
         UNION ALL SELECT 'riesgo', id, titulo, organizacion_id, responsable_id, revisar, '/sistema-calidad/riesgos/' || id
         FROM sgc_riesgos WHERE cerrado IS NULL AND revisar < ?1
         UNION ALL SELECT 'requisito', id, fuente, organizacion_id, responsable_id, revisar, '/sistema-calidad?ver=requisitos'
         FROM sgc_requisitos WHERE aplica = 1 AND revisar < ?1 AND (hasta IS NULL OR hasta >= ?1)
         UNION ALL SELECT 'objetivo', id, titulo, organizacion_id, responsable_id, plazo, '/sistema-calidad?ver=objetivos'
         FROM sgc_objetivos WHERE estado = 'abierto' AND plazo < ?1
         UNION ALL SELECT 'revision', id, titulo, organizacion_id, responsable_id, fecha,
           '/sistema-calidad/revisiones/' || id FROM sgc_revisiones WHERE estado = 'preparando' AND fecha < ?1`,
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
    // Los que ya se han renovado no; tampoco los que caducaron hace mucho y nadie ha querido renovar.
    db
      .prepare(
        `SELECT x.id, x.organizacion_id, x.titulo, x.valido_hasta FROM reconocimientos x
         WHERE x.tipo = 'evaluacion' AND x.valido_hasta BETWEEN ? AND ? AND NOT EXISTS (SELECT 1 FROM reconocimientos z
           WHERE z.organizacion_id = x.organizacion_id AND z.titulo = x.titulo AND z.fecha > x.fecha)`,
      )
      .bind(sumarDias(hoy, -30), sumarDias(hoy, 365))
      .all<{ id: number; organizacion_id: number; titulo: string; valido_hasta: string }>(),
    // Las fechas de un contrato o de una ley: se avisa a quien planifica tres días antes y al pasarse, sin esperar más.
    db
      .prepare(
        `SELECT id, titulo, organizacion_id, responsable_id, fecha_objetivo AS fecha, fecha_clase AS clase
         FROM no_conformidades WHERE estado = 'abierta' AND fecha_clase <> 'casa' AND fecha_objetivo <= ?`,
      )
      .bind(sumarDias(hoy, 3))
      .all<Omit<Tarde, 'tipo' | 'enlace'> & { clase: 'contrato' | 'ley' }>(),
  ]);
  const tarde = [...primera.results, ...segunda.results];
  const ns: Notificacion[] = condiciones.results.map((v) => ({
    ...{ para: 'ordenes.planificar', organizacion: v.organizacion_id, tipo: 'contrato' },
    texto: `${v.nombre} tenía hasta el ${v.plazo} para cumplir lo que se le pidió`,
    ...{ enlace: `/proveedores/${v.proveedor_id}`, clave: `valoracion:${v.id}:${v.plazo}` },
  }));
  for (const x of obligadas.results) {
    const pasada = x.fecha < hoy;
    ns.push({
      ...{ para: 'ordenes.planificar', organizacion: x.organizacion_id, tipo: 'alarma' },
      texto: `${pasada ? 'Se ha pasado' : 'Se acerca'} la fecha que marca ${x.clase === 'ley' ? 'la ley' : 'el contrato'} (${x.fecha}): «${x.titulo}»`,
      ...{ enlace: `/no-conformidades/${x.id}`, clave: `obligada:${x.id}:${x.fecha}:${pasada ? 'tarde' : 'cerca'}` },
    });
  }
  if (!tarde.length && !certificados.results.length) return ns;
  const ajustes = await lectorDeAjustes(db);
  for (const x of certificados.results)
    if (x.valido_hasta <= sumarDias(hoy, Number(ajustes(x.organizacion_id).dias_aviso_caducidad)))
      ns.push({
        ...{ para: 'ordenes.planificar', organizacion: x.organizacion_id, tipo: 'accion' },
        texto: `«${x.titulo}» ${x.valido_hasta < hoy ? 'caducó' : 'caduca'} el ${x.valido_hasta}`,
        ...{ enlace: '/autoevaluacion?ver=fuera', clave: `certificado:${x.id}:${x.valido_hasta}` },
      });
  const dias = new Map<number, number>();
  for (const x of tarde) {
    if (x.tipo !== 'no_conformidad' && x.tipo !== 'accion' && x.tipo !== 'auditoria')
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
