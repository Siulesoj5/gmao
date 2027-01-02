import { COLUMNAS_VENCIMIENTO, type PlanVencimiento, proxima, sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { avisarDesde, periodo, type Vigencia } from '../../coberturas/domain/vigencia.ts';
import { avisosDeCalidad } from '../../calidad/infra/avisos.ts';
import { avisosDePeticiones } from '../../calidad/infra/peticiones.ts';
import { avisosDeReclamaciones } from '../../calidad/infra/reclamaciones.ts';
import { avisosDeHabilitaciones } from '../../habilitaciones/infra/avisos.ts';
import { avisosDeCompromisos } from '../../plan/infra/avisos.ts';
import { avisosDeNormas } from '../../normas/infra/avisos.ts';
import { avisosDeCondiciones } from '../../ordenes/infra/condiciones.ts';
import { avisosSinMedir } from '../../preventivo/infra/sin-medir.ts';
import { avisosDeTitularidad } from '../../activos/infra/ficha.ts';
import { avisosDeSalidas } from '../../activos/infra/salidas.ts';
import { avisosDeMaletines } from '../../maletines/infra/avisos.ts';
import { avisosDeCompetencias } from '../../competencias/infra/avisos.ts';
import { avisosDeCiclo } from '../../almacen/infra/ciclo.ts';
import { avisosDePermisos } from '../../almacen/infra/ajeno.ts';
import { avisosDeImportancia } from '../../almacen/infra/importancia.ts';
import { avisosDeCuentas } from '../../almacen/infra/cuentas.ts';
import { revisarInventarios } from '../../almacen/infra/inventarios.ts';
import { avisosDeEntregas } from '../../entregas/infra/avisos.ts';
import { sentenciasLecturas } from '../../documentos/infra/distribucion.ts';
import { nowStamp } from '../../../shared/http.ts';
import { DIAS_SIN_RESPUESTA } from '../../servicios/domain/reglas.ts';
import { medidas, type Tiempos } from '../../servicios/domain/tiempos.ts';
import { calibracionesQueVencen } from '../../instrumentos/infra/consultas.ts';
import { notificar, type Notificacion } from './notificar.ts';

/** Con cuántos días de antelación se avisa de un lote que caduca. */
const DIAS_LOTE = 30;

/**
 * Lo que se comprueba en la tarea programada para avisar sin que nadie tenga que mirar: pedidos que no han llegado en
 * la fecha prevista, inspecciones obligatorias y documentos que caducan o hay que revisar en 30 días o menos, y acciones
 * de mejora vencidas, y contratos y garantías que se acaban, y proveedores que no contestan o no llegan a tiempo. Cada aviso lleva una clave, así que no se repite.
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
      `SELECT p.id, p.titulo, a.codigo, a.organizacion_id, ${COLUMNAS_VENCIMIENTO}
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
      `SELECT id, titulo, responsable_id, fecha_limite, organizacion_id FROM acciones
       WHERE estado IN ('pendiente', 'en_curso') AND fecha_limite IS NOT NULL AND fecha_limite < ?
         AND responsable_id IS NOT NULL`,
    )
    .bind(hoy)
    .all<{ id: number; titulo: string; responsable_id: number; fecha_limite: string; organizacion_id: number }>();
  for (const a of acciones) {
    ns.push({
      para: [a.responsable_id],
      organizacion: a.organizacion_id,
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
  const { results: contratos } = await db
    .prepare(
      `SELECT x.*, p.nombre AS proveedor FROM coberturas x JOIN proveedores p ON p.id = x.proveedor_id
       WHERE x.estado = 'vigente' AND x.hasta IS NOT NULL`,
    )
    .all<
      Vigencia & {
        id: number;
        clase: string;
        titulo: string;
        proveedor: string;
        organizacion_id: number;
        responsable_id: number | null;
      }
    >();
  for (const x of contratos) {
    const { vence } = periodo(x, hoy);
    if (!vence || vence < hoy || hoy < avisarDesde(x, hoy)!) continue;
    const que = x.clase === 'garantia' ? 'La garantía' : 'El contrato';
    ns.push({
      para: x.responsable_id ? [x.responsable_id] : 'costes.gestionar',
      organizacion: x.organizacion_id,
      tipo: 'contrato',
      texto: x.renueva_meses
        ? `${que} «${x.titulo}» de ${x.proveedor} se renueva solo el ${vence}. Para no renovarlo, avisa antes del ${sumarDias(vence, -x.preaviso_dias)}`
        : `${que} «${x.titulo}» de ${x.proveedor} acaba el ${vence}`,
      enlace: `/contratos/${x.id}`,
      clave: `contrato:${x.id}:${vence}`,
    });
  }
  const { results: repasar } = await db
    .prepare(
      `SELECT x.id, x.organizacion_id, x.proxima, p.nombre FROM externalizacion_revisiones x
       JOIN proveedores p ON p.id = x.proveedor_id
       WHERE x.estado = 'aprobada' AND x.proxima <= ? AND p.activo = 1 AND NOT EXISTS (
         SELECT 1 FROM externalizacion_revisiones z WHERE z.proveedor_id = x.proveedor_id AND z.id > x.id
           AND z.organizacion_id = x.organizacion_id AND z.cobertura_id IS x.cobertura_id AND z.estado <> 'descartada')`,
    )
    .bind(hoy)
    .all<{ id: number; organizacion_id: number; proxima: string; nombre: string }>();
  for (const x of repasar)
    ns.push({
      ...{ para: 'ordenes.planificar', organizacion: x.organizacion_id, tipo: 'contrato' },
      texto: `Toca mirar si compensa seguir encargando trabajos a ${x.nombre}`.slice(0, 300),
      ...{ enlace: `/proveedores/revisiones/${x.id}`, clave: `externalizacion:${x.id}:${x.proxima}` },
    });
  for (const x of await calibracionesQueVencen(db, limite))
    ns.push({
      ...{ para: x.custodio_id ? [x.custodio_id] : 'preventivo.gestionar', organizacion: x.organizacion_id },
      tipo: 'inspeccion',
      texto: `${x.codigo}: la calibración ${x.vence < hoy ? 'caducó' : 'caduca'} el ${x.vence}`,
      ...{ enlace: `/instrumentos/${x.id}`, clave: `calibracion:${x.id}:${x.vence}` },
    });
  const { results: calidad } = await db
    .prepare(
      `SELECT id, titulo, organizacion_id, responsable_id, fecha_objetivo FROM no_conformidades
       WHERE estado = 'abierta' AND fecha_objetivo < ?`,
    )
    .bind(hoy)
    .all<{
      id: number;
      titulo: string;
      organizacion_id: number;
      responsable_id: number | null;
      fecha_objetivo: string;
    }>();
  for (const x of calidad)
    ns.push({
      ...{ para: x.responsable_id ? [x.responsable_id] : 'ordenes.planificar', organizacion: x.organizacion_id },
      ...{ tipo: 'accion', texto: `La no conformidad «${x.titulo}» tenía que estar cerrada el ${x.fecha_objetivo}` },
      ...{ enlace: `/no-conformidades/${x.id}`, clave: `no_conformidad:${x.id}:${x.fecha_objetivo}` },
    });
  const { results: auditorias } = await db
    .prepare(
      `SELECT id, titulo, organizacion_id, auditor_id, fecha FROM calidad_auditorias
       WHERE estado = 'planificada' AND fecha <= ?`,
    )
    .bind(sumarDias(hoy, 7))
    .all<{ id: number; titulo: string; organizacion_id: number; auditor_id: number | null; fecha: string }>();
  for (const x of auditorias) {
    const pasada = x.fecha < hoy;
    ns.push({
      ...{
        para: x.auditor_id ? [x.auditor_id] : 'ordenes.planificar',
        organizacion: x.organizacion_id,
        tipo: 'accion',
      },
      texto: `La auditoría «${x.titulo}» ${pasada ? 'tenía que empezar' : 'es'} el ${x.fecha}`,
      ...{ enlace: `/auditorias/${x.id}`, clave: `auditoria:${x.id}:${x.fecha}${pasada ? ':tarde' : ''}` },
    });
  }
  const { results: sinRespuesta } = await db
    .prepare(
      `SELECT x.id, x.orden_id, p.nombre AS proveedor, a.organizacion_id FROM reclamaciones x
       JOIN coberturas cb ON cb.id = x.cobertura_id JOIN proveedores p ON p.id = cb.proveedor_id
       JOIN ordenes o ON o.id = x.orden_id JOIN activos a ON a.id = o.activo_id
       WHERE x.estado = 'enviada' AND x.enviada <= ?`,
    )
    .bind(sumarDias(hoy, -DIAS_SIN_RESPUESTA))
    .all<{ id: number; orden_id: number; proveedor: string; organizacion_id: number }>();
  for (const x of sinRespuesta)
    ns.push({
      ...{ para: 'ordenes.planificar', organizacion: x.organizacion_id, tipo: 'contrato' },
      texto: `${x.proveedor} no ha contestado en ${DIAS_SIN_RESPUESTA} días a la reclamación de la orden ${x.orden_id}`,
      enlace: `/ordenes/${x.orden_id}`,
      clave: `reclamacion:${x.id}`,
    });
  const { results: tiempos } = await db
    .prepare(
      `SELECT t.*, a.organizacion_id, p.nombre AS proveedor FROM orden_tiempos_proveedor t
       JOIN ordenes o ON o.id = t.orden_id JOIN activos a ON a.id = o.activo_id
       LEFT JOIN coberturas x ON x.id = o.cobertura_id
       JOIN proveedores p ON p.id = COALESCE(x.proveedor_id, o.proveedor_id)
       WHERE t.resuelve IS NULL AND o.estado NOT IN ('terminada', 'cerrada', 'cancelada')`,
    )
    .all<Tiempos & { orden_id: number; organizacion_id: number; proveedor: string }>();
  for (const t of tiempos) {
    const m = medidas(t, nowStamp());
    for (const [hito, que] of [
      ['llegada', 'no ha llegado'],
      ['solucion', 'no lo ha resuelto'],
    ] as const)
      if (m[hito].estado === 'tarde' && (hito === 'solucion' || !t.llega))
        ns.push({
          ...{ para: 'ordenes.planificar', organizacion: t.organizacion_id, tipo: 'contrato' },
          texto: `${t.proveedor} ${que} en las ${m[hito].pactadas} h del contrato (orden ${t.orden_id})`,
          enlace: `/ordenes/${t.orden_id}`,
          clave: `proveedor_${hito}:${t.orden_id}`,
        });
  }
  const manana = sumarDias(hoy, 1);
  const { results: citas } = await db
    .prepare(
      `SELECT x.id, x.orden_id, x.dia, x.hora, x.estado, x.responsable_id, p.nombre AS proveedor, a.organizacion_id
       FROM visitas_proveedor x JOIN proveedores p ON p.id = x.proveedor_id JOIN ordenes o ON o.id = x.orden_id
       JOIN activos a ON a.id = o.activo_id
       WHERE x.dia = ? AND x.estado IN ('propuesta', 'confirmada') AND o.estado NOT IN ('terminada', 'cerrada', 'cancelada')`,
    )
    .bind(manana)
    .all<{
      id: number;
      orden_id: number;
      dia: string;
      hora: string;
      estado: 'propuesta' | 'confirmada';
      responsable_id: number | null;
      proveedor: string;
      organizacion_id: number;
    }>();
  for (const x of citas) {
    const comun = { tipo: 'accion', enlace: `/ordenes/${x.orden_id}` } as const;
    if (x.estado === 'propuesta')
      ns.push({
        ...{
          ...comun,
          para: 'ordenes.planificar',
          organizacion: x.organizacion_id,
          clave: `visita_sin:${x.id}:${x.dia}`,
        },
        texto: `${x.proveedor} viene mañana a las ${x.hora} y no lo ha confirmado (orden ${x.orden_id})`,
      });
    if (x.responsable_id)
      ns.push({
        ...{ ...comun, para: [x.responsable_id], clave: `visita:${x.id}:${x.dia}` },
        texto: `Mañana a las ${x.hora} recibes a ${x.proveedor} por la orden ${x.orden_id}`,
      });
  }
  const { results: fuera } = await db
    .prepare(
      `SELECT x.id, x.orden_id, x.concepto, x.antes_de, p.nombre AS proveedor, a.organizacion_id
       FROM orden_materiales_proveedor x JOIN proveedores p ON p.id = x.proveedor_id JOIN ordenes o ON o.id = x.orden_id
       JOIN activos a ON a.id = o.activo_id WHERE x.que = 'se_lleva' AND x.vuelto IS NULL AND x.antes_de < ?`,
    )
    .bind(hoy)
    .all<{
      id: number;
      orden_id: number;
      concepto: string;
      antes_de: string;
      proveedor: string;
      organizacion_id: number;
    }>();
  for (const x of fuera)
    ns.push({
      ...{ para: 'ordenes.planificar', organizacion: x.organizacion_id, tipo: 'contrato' },
      texto: `${x.proveedor} tenía que devolver ${x.concepto} el ${x.antes_de}`,
      ...{ enlace: `/ordenes/${x.orden_id}`, clave: `por_volver:${x.id}:${x.antes_de}` },
    });
  const { results: porArreglar } = await db
    .prepare(
      `SELECT x.id, x.orden_id, p.nombre AS proveedor, a.organizacion_id FROM orden_recepciones x
       JOIN proveedores p ON p.id = x.proveedor_id JOIN ordenes o ON o.id = x.orden_id JOIN activos a ON a.id = o.activo_id
       WHERE x.antes_de < ? AND o.estado NOT IN ('cerrada', 'cancelada')
         AND NOT EXISTS (SELECT 1 FROM orden_recepciones y WHERE y.orden_id = x.orden_id AND y.id > x.id)`,
    )
    .bind(hoy)
    .all<{ id: number; orden_id: number; proveedor: string; organizacion_id: number }>();
  for (const x of porArreglar)
    ns.push({
      ...{ para: 'ordenes.planificar', organizacion: x.organizacion_id, tipo: 'contrato' },
      texto: `${x.proveedor} no ha arreglado a tiempo lo que quedaba en la orden ${x.orden_id}`,
      ...{ enlace: `/ordenes/${x.orden_id}`, clave: `por_arreglar:${x.id}` },
    });
  // Los papeles de proveedores que caducan y no tienen otro que valga más tiempo.
  const { results: papeles } = await db
    .prepare(
      `SELECT x.id, x.proveedor_id, x.hasta, t.nombre AS papel, p.nombre AS proveedor, x.organizacion_id
       FROM proveedor_papeles x JOIN papeles_tipos t ON t.id = x.tipo_id JOIN proveedores p ON p.id = x.proveedor_id
       WHERE x.hasta BETWEEN ? AND ? AND x.estado = 'vale' AND t.activo = 1
         AND NOT EXISTS (SELECT 1 FROM proveedor_papeles y WHERE y.tipo_id = x.tipo_id AND y.proveedor_id = x.proveedor_id
           AND y.persona_id IS x.persona_id AND y.estado = 'vale' AND (y.hasta IS NULL OR y.hasta > x.hasta))`,
    )
    .bind(hoy, sumarDias(hoy, 30))
    .all<{
      id: number;
      proveedor_id: number;
      hasta: string;
      papel: string;
      proveedor: string;
      organizacion_id: number;
    }>();
  for (const x of papeles)
    ns.push({
      ...{ para: 'ordenes.planificar', organizacion: x.organizacion_id, tipo: 'contrato' },
      texto: `${x.proveedor}: «${x.papel}» caduca el ${x.hasta}`,
      ...{ enlace: `/proveedores/${x.proveedor_id}`, clave: `papel:${x.id}:${x.hasta}` },
    });
  const { results: caducan } = await db
    .prepare(
      `SELECT * FROM (SELECT x.id, x.codigo, x.caduca, x.organizacion_id, x.repuesto_id, r.codigo AS repuesto,
         (SELECT SUM(cantidad) FROM movimientos WHERE lote_id = x.id) AS hay
       FROM lotes x JOIN repuestos r ON r.id = x.repuesto_id WHERE x.caduca <= ? AND x.retirado = '') WHERE hay > 0`,
    )
    .bind(sumarDias(hoy, DIAS_LOTE))
    .all<{
      id: number;
      codigo: string;
      caduca: string;
      organizacion_id: number;
      repuesto_id: number;
      repuesto: string;
    }>();
  for (const x of caducan)
    ns.push({
      ...{ para: 'almacen.gestionar', organizacion: x.organizacion_id, tipo: 'stock' },
      texto: `${x.repuesto}, ${x.codigo}: ${x.caduca < hoy ? 'caducó' : 'caduca'} el ${x.caduca}`,
      enlace: `/almacen/${x.repuesto_id}`,
      clave: `lote:${x.id}:${x.caduca}:${x.caduca < hoy ? 'pasado' : 'cerca'}`,
    });
  // Copias en papel de algo que ya no vale: una hoja antigua en el taller es un peligro.
  const { results: enPapel } = await db
    .prepare(
      `SELECT d.id, d.codigo, d.titulo, d.organizacion_id, d.responsable_id, COUNT(*) AS n, MAX(k.id) AS ultima
       FROM documento_copias k JOIN documento_revisiones r ON r.id = k.revision_id JOIN documentos d ON d.id = r.documento_id
       WHERE k.recogida IS NULL AND r.vigor_hasta <= ? GROUP BY d.id`,
    )
    .bind(hoy)
    .all<{
      id: number;
      codigo: string;
      titulo: string;
      organizacion_id: number;
      responsable_id: number | null;
      n: number;
      ultima: number;
    }>();
  for (const d of enPapel)
    ns.push({
      para: d.responsable_id ? [d.responsable_id] : 'documentos.editar',
      ...{ organizacion: d.organizacion_id, tipo: 'documento' },
      texto: `${d.codigo} «${d.titulo}»: hay que recoger ${d.n === 1 ? 'una copia' : `${d.n} copias`} en papel que ya no vale${d.n === 1 ? '' : 'n'}`,
      enlace: `/documentos/${d.id}`,
      clave: `copias:${d.id}:${d.ultima}`,
    });
  ns.push(
    ...(await avisosDeCalidad(db, hoy)),
    ...(await avisosDePeticiones(db, hoy)),
    ...(await avisosDeReclamaciones(db, hoy)),
    ...(await avisosDeEntregas(db, hoy)),
    ...(await revisarInventarios(db, hoy)),
    ...(await avisosDeCiclo(db, hoy)),
    ...(await avisosDeCuentas(db)),
    ...(await avisosDeImportancia(db, hoy)),
    ...(await avisosDePermisos(db, hoy)),
    ...(await avisosDeCompetencias(db, hoy)),
    ...(await avisosDeHabilitaciones(db, hoy)),
    ...(await avisosDeNormas(db, hoy)),
    ...(await avisosDeCompromisos(db, hoy)),
    ...(await avisosDeMaletines(db, hoy)),
    ...(await avisosDeCondiciones(db, hoy)),
    ...(await avisosDeSalidas(db, hoy)),
    ...(await avisosDeTitularidad(db, hoy)),
    ...(await avisosSinMedir(db, hoy)),
  );
  // Lo que ha empezado a valer hoy: quien tuvo que leer la revisión de antes tiene que leer la nueva.
  await db.batch(sentenciasLecturas(db));
  await notificar(db, ...ns);
  return ns.length;
}
