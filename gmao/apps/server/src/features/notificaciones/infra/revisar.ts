import { type PlanVencimiento, proxima, sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { notificar, type Notificacion } from './notificar.ts';

/**
 * Lo que se comprueba en la tarea programada para avisar sin que nadie tenga que mirar: pedidos que no han llegado en
 * la fecha prevista, inspecciones obligatorias y documentos que caducan o hay que revisar en 30 días o menos, y acciones
 * de mejora vencidas. Cada aviso lleva una clave, así que no se repite.
 */
export async function revisarAvisos(db: D1Database, hoy: string): Promise<number> {
  const ns: Notificacion[] = [];
  const { results: tarde } = await db
    .prepare(
      `SELECT p.id, p.fecha_prevista, pr.nombre AS proveedor, p.organizacion_id FROM pedidos p
       JOIN proveedores pr ON pr.id = p.proveedor_id
       WHERE p.estado IN ('pedido', 'parcial') AND p.fecha_prevista IS NOT NULL AND p.fecha_prevista < ?`,
    )
    .bind(hoy)
    .all<{ id: number; fecha_prevista: string; proveedor: string; organizacion_id: number }>();
  for (const p of tarde) {
    ns.push({
      para: 'almacen.gestionar',
      organizacion: p.organizacion_id,
      tipo: 'pedido_tarde',
      texto: `El pedido ${p.id} a ${p.proveedor} tenía que llegar el ${p.fecha_prevista} y no ha llegado`,
      enlace: `/almacen/pedidos/${p.id}`,
      clave: `pedido_tarde:${p.id}:${p.fecha_prevista}`,
    });
  }
  const { results: planes } = await db
    .prepare(
      `SELECT p.id, p.titulo, a.codigo, a.organizacion_id, p.frecuencia_tipo, p.frecuencia_valor, p.ultima_fecha,
         p.ultimas_horas
       FROM planes p JOIN activos a ON a.id = p.activo_id
       WHERE p.activo = 1 AND p.tipo_inspeccion IS NOT NULL AND p.frecuencia_tipo != 'horas'`,
    )
    .all<PlanVencimiento & { id: number; titulo: string; codigo: string; organizacion_id: number }>();
  const limite = sumarDias(hoy, 30);
  for (const p of planes) {
    const caduca = proxima(p).fecha;
    if (caduca === null || caduca > limite) continue;
    ns.push({
      para: 'preventivo.gestionar',
      organizacion: p.organizacion_id,
      tipo: 'inspeccion',
      texto:
        caduca < hoy
          ? `${p.codigo}: «${p.titulo}» caducó el ${caduca}`
          : `${p.codigo}: «${p.titulo}» caduca el ${caduca}`,
      enlace: '/preventivo?vista=reglamentario',
      clave: `inspeccion:${p.id}:${caduca}`,
    });
  }
  const { results: acciones } = await db
    .prepare(
      `SELECT id, titulo, responsable_id, fecha_limite FROM acciones
       WHERE estado IN ('pendiente', 'en_curso') AND fecha_limite IS NOT NULL AND fecha_limite < ?
         AND responsable_id IS NOT NULL`,
    )
    .bind(hoy)
    .all<{ id: number; titulo: string; responsable_id: number; fecha_limite: string }>();
  for (const a of acciones) {
    ns.push({
      para: [a.responsable_id],
      tipo: 'accion',
      texto: `La acción «${a.titulo}» venció el ${a.fecha_limite}`,
      enlace: '/mejora',
      clave: `accion:${a.id}:${a.fecha_limite}`,
    });
  }
  const { results: docs } = await db
    .prepare(
      `SELECT d.id, d.codigo, d.titulo, d.organizacion_id, d.responsable_id, r.revisar, r.caduca FROM documentos d
       JOIN documento_revisiones r ON r.documento_id = d.id
       WHERE r.estado = 'publicada' AND r.vigor_desde <= ?1 AND (r.vigor_hasta IS NULL OR r.vigor_hasta > ?1)
         AND (r.revisar <= ?2 OR r.caduca <= ?2)`,
    )
    .bind(hoy, limite)
    .all<{
      id: number;
      codigo: string;
      titulo: string;
      organizacion_id: number;
      responsable_id: number | null;
      revisar: string | null;
      caduca: string | null;
    }>();
  for (const d of docs)
    for (const [que, dia] of [
      ['caduca', d.caduca],
      ['hay que revisarlo', d.revisar],
    ] as const) {
      if (dia === null || dia > limite) continue;
      ns.push({
        para: d.responsable_id ? [d.responsable_id] : 'documentos.editar',
        organizacion: d.organizacion_id,
        tipo: 'documento',
        texto: `${d.codigo} «${d.titulo}»: ${que} el ${dia}`,
        enlace: `/documentos/${d.id}`,
        clave: `documento:${d.id}:${que}:${dia}`,
      });
    }
  await notificar(db, ...ns);
  return ns.length;
}
