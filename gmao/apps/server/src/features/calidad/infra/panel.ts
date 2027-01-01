import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos, orgDe, tiene } from '../../../shared/acceso.ts';
import { type OpResponse, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp } from '../../../shared/http.ts';
import { pareto } from '../../indicadores/domain/pareto.ts';
import { aptitud, type Aparato } from '../../instrumentos/domain/aptitud.ts';
import { actuacionesVivas } from '../../instrumentos/infra/consultas.ts';
import { ajustesDe } from '../../organizaciones/infra/ajustes.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { ordenar, type Pendiente } from '../domain/panel.ts';
import { noConformidadesVisibles } from './http.ts';

/** Todo lo pendiente de calidad junto, y de dónde vienen las no conformidades. En /api/calidad. */
export const panelCalidad = new Hono<AppEnv>();
panelCalidad.use('*', conPermiso('ordenes.ver_todas'));

type Fila = Pick<Pendiente, 'tipo' | 'id' | 'titulo' | 'fecha' | 'responsable_id' | 'responsable'> & {
  estado: string;
  grave: number;
  de_tipo: 'no_conformidad' | 'proyecto' | 'analisis' | 'amfe' | 'autoevaluacion' | 'riesgo' | 'revision' | null;
  de_id: number | null;
};
const QUE: Record<string, string> = {
  'no_conformidad:sin_valorar': 'Falta decir cómo de grave es',
  'no_conformidad:abierta': 'Sin cerrar',
  'accion:pendiente': 'Por hacer',
  'accion:en_curso': 'Haciéndose',
  'accion:hecha': 'Hecha, falta comprobar si ha funcionado',
  'proyecto:abierto': 'En marcha',
  'auditoria:planificada': 'Por empezar',
  'auditoria:en_curso': 'Haciéndose',
  'auditoria:informe': 'Informe por aprobar',
  'auditoria:seguimiento': 'Resolviendo lo que salió',
  'control:abierto': 'Sin terminar de medir',
  'control:por_decidir': 'Medido, falta decidir',
  'amfe:borrador': 'Sin aprobar',
  'amfe:revisar': 'Toca revisarlo',
  'autoevaluacion:abierta': 'Cada uno está puntuando',
  'autoevaluacion:consenso': 'Falta acordar las notas',
  'riesgo:sin_accion': 'Riesgo alto, y no se está haciendo nada',
  'riesgo:revisar': 'Toca repasarlo',
  'requisito:revisar': 'Toca comprobar que se sigue cumpliendo',
  'certificado:caduca': 'Hay que renovarlo',
  'objetivo:abierto': 'Se acaba el plazo: hay que ver si se ha llegado',
  'revision:preparando': 'Sin cerrar',
  'revision:cerrada': 'Toca hacer la siguiente',
  'proveedor:propuesta': 'Valoración por aprobar',
  'proveedor:condiciones': 'Tiene condiciones que cumplir',
};
const TOPE = 500;

panelCalidad.get('/', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const hoy = nowStamp().slice(0, 10);
  const meses = Number(c.req.query('meses') ?? 12);
  if (![3, 6, 12, 24].includes(meses)) fail(400, 'Se puede mirar 3, 6, 12 o 24 meses');
  const d = new Date(`${hoy}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - meses);
  const desde = d.toISOString().slice(0, 10);
  const aparatos = tiene(u, 'preventivo.ver');
  const proveedores = tiene(u, 'proveedores.ver');
  const maquina = `(x.activo_id IS NULL OR ${filtroActivos(u)})`;

  const [filas, ncs, lista, actos, ajustes] = await Promise.all([
    db.batch<Fila>([
      db.prepare(
        `SELECT 'no_conformidad' AS tipo, x.id, x.titulo, x.fecha_objetivo AS fecha, x.responsable_id,
           r.nombre AS responsable, CASE WHEN x.gravedad IS NULL THEN 'sin_valorar' ELSE 'abierta' END AS estado,
           COALESCE(x.gravedad = 'critica', 0) AS grave, NULL AS de_tipo, NULL AS de_id
         FROM no_conformidades x LEFT JOIN activos a ON a.id = x.activo_id LEFT JOIN usuarios r ON r.id = x.responsable_id
         WHERE x.estado = 'abierta' AND ${noConformidadesVisibles(u)} LIMIT ${TOPE}`,
      ),
      db
        .prepare(
          `SELECT 'accion' AS tipo, x.id, x.titulo, CASE WHEN x.estado = 'hecha' THEN NULL ELSE x.fecha_limite END AS fecha,
             x.responsable_id, r.nombre AS responsable, x.estado, 0 AS grave,
             CASE WHEN x.no_conformidad_id IS NOT NULL THEN 'no_conformidad' WHEN x.proyecto_id IS NOT NULL THEN 'proyecto'
               WHEN x.amfe_fila_id IS NOT NULL THEN 'amfe' WHEN x.autoevaluacion_id IS NOT NULL THEN 'autoevaluacion'
               WHEN x.sgc_riesgo_id IS NOT NULL THEN 'riesgo'
               WHEN x.sgc_revision_id IS NOT NULL THEN 'revision'
               WHEN x.externalizacion_id IS NOT NULL THEN 'externalizacion'
               WHEN x.analisis_id IS NOT NULL THEN 'analisis' END AS de_tipo,
             COALESCE(x.no_conformidad_id, x.proyecto_id, f.amfe_id, x.autoevaluacion_id, x.sgc_riesgo_id, x.sgc_revision_id,
               x.externalizacion_id,
               x.analisis_id) AS de_id
           FROM acciones x LEFT JOIN usuarios r ON r.id = x.responsable_id
           LEFT JOIN proyectos_mejora p ON p.id = x.proyecto_id LEFT JOIN amfe_filas f ON f.id = x.amfe_fila_id
           WHERE x.organizacion_id = ? AND (x.estado IN ('pendiente', 'en_curso')
             OR (x.estado = 'hecha' AND x.eficacia = '' AND (x.proyecto_id IS NULL OR p.estado = 'abierto')))
           LIMIT ${TOPE}`,
        )
        .bind(org),
      db
        .prepare(
          `SELECT 'proyecto' AS tipo, x.id, x.titulo, x.fecha_limite AS fecha, x.responsable_id, r.nombre AS responsable,
             x.estado, 0 AS grave, NULL AS de_tipo, NULL AS de_id
           FROM proyectos_mejora x LEFT JOIN usuarios r ON r.id = x.responsable_id
           WHERE x.organizacion_id = ? AND x.estado = 'abierto' LIMIT ${TOPE}`,
        )
        .bind(org),
      // Las que quedan para más adelante todavía no son un pendiente.
      db
        .prepare(
          `SELECT 'auditoria' AS tipo, x.id, x.titulo, CASE WHEN x.estado = 'planificada' THEN x.fecha END AS fecha,
             x.auditor_id AS responsable_id, r.nombre AS responsable, x.estado, 0 AS grave, NULL AS de_tipo, NULL AS de_id
           FROM calidad_auditorias x LEFT JOIN usuarios r ON r.id = x.auditor_id
           WHERE x.organizacion_id = ?1 AND (x.estado IN ('en_curso', 'informe', 'seguimiento')
             OR (x.estado = 'planificada' AND x.fecha <= ?2)) LIMIT ${TOPE}`,
        )
        .bind(org, sumarDias(hoy, 30)),
      db
        .prepare(
          `SELECT 'control' AS tipo, k.id, p.nombre || COALESCE(' de la orden ' || k.orden_id, '') AS titulo, NULL AS fecha,
             k.inspector_id AS responsable_id, r.nombre AS responsable, k.estado, 0 AS grave, NULL AS de_tipo,
             NULL AS de_id
           FROM controles k JOIN control_planes p ON p.id = k.plan_id LEFT JOIN usuarios r ON r.id = k.inspector_id
           LEFT JOIN ordenes x ON x.id = k.orden_id LEFT JOIN activos a ON a.id = x.activo_id
           WHERE k.organizacion_id = ? AND k.estado IN ('abierto', 'por_decidir') AND ${maquina} LIMIT ${TOPE}`,
        )
        .bind(org),
      db
        .prepare(
          `SELECT 'proveedor' AS tipo, x.proveedor_id AS id, p.nombre AS titulo, x.plazo AS fecha,
             NULL AS responsable_id, NULL AS responsable,
             CASE x.estado WHEN 'propuesta' THEN 'propuesta' ELSE 'condiciones' END AS estado, 0 AS grave,
             NULL AS de_tipo, NULL AS de_id
           FROM valoraciones x JOIN proveedores p ON p.id = x.proveedor_id
           WHERE x.organizacion_id = ? AND ${proveedores ? 1 : 0} = 1 AND (x.estado = 'propuesta'
             OR (x.estado = 'aprobada' AND x.recomendacion <> 'mantener' AND x.plazo IS NOT NULL
               AND NOT EXISTS (SELECT 1 FROM valoraciones w WHERE w.proveedor_id = x.proveedor_id AND w.para = x.para
                 AND w.organizacion_id = x.organizacion_id AND w.estado = 'aprobada' AND w.id > x.id))) LIMIT ${TOPE}`,
        )
        .bind(org),
      db
        .prepare(
          `SELECT 'amfe' AS tipo, x.id, x.titulo, x.revisar AS fecha, x.responsable_id, r.nombre AS responsable,
             CASE WHEN x.aprobado IS NULL THEN 'borrador' ELSE 'revisar' END AS estado, 0 AS grave, NULL AS de_tipo,
             NULL AS de_id
           FROM amfes x LEFT JOIN activos a ON a.id = x.activo_id LEFT JOIN usuarios r ON r.id = x.responsable_id
           WHERE x.organizacion_id = ?1 AND x.retirado = 0 AND (x.aprobado IS NULL OR x.revisar <= ?2) AND ${maquina}
           LIMIT ${TOPE}`,
        )
        .bind(org, sumarDias(hoy, 30)),
      db
        .prepare(
          `SELECT 'autoevaluacion' AS tipo, x.id, x.titulo, x.fecha_limite AS fecha, x.responsable_id,
             r.nombre AS responsable, x.estado, 0 AS grave, NULL AS de_tipo, NULL AS de_id
           FROM autoevaluaciones x LEFT JOIN usuarios r ON r.id = x.responsable_id
           WHERE x.organizacion_id = ? AND x.estado IN ('abierta', 'consenso') LIMIT ${TOPE}`,
        )
        .bind(org),
      db
        .prepare(
          `SELECT * FROM (SELECT 'riesgo' AS tipo, x.id, x.titulo, x.revisar AS fecha, x.responsable_id,
               r.nombre AS responsable, CASE WHEN x.tipo = 'riesgo' AND v.nivel = 'alto' AND NOT EXISTS (SELECT 1
                 FROM acciones z WHERE z.sgc_riesgo_id = x.id AND z.estado <> 'descartada') THEN 'sin_accion'
                 ELSE 'revisar' END AS estado, 0 AS grave, NULL AS de_tipo, NULL AS de_id
             FROM sgc_riesgos x LEFT JOIN usuarios r ON r.id = x.responsable_id JOIN sgc_riesgo_valoraciones v
               ON v.id = (SELECT MAX(z.id) FROM sgc_riesgo_valoraciones z WHERE z.riesgo_id = x.id)
             WHERE x.organizacion_id = ?1 AND x.cerrado IS NULL)
           WHERE estado = 'sin_accion' OR fecha <= ?2 LIMIT ${TOPE}`,
        )
        .bind(org, sumarDias(hoy, 30)),
      db
        .prepare(
          `SELECT 'requisito' AS tipo, x.id, x.fuente || ': ' || substr(x.que, 1, 120) AS titulo, x.revisar AS fecha,
             x.responsable_id, r.nombre AS responsable, 'revisar' AS estado, 0 AS grave, NULL AS de_tipo, NULL AS de_id
           FROM sgc_requisitos x LEFT JOIN usuarios r ON r.id = x.responsable_id
           WHERE x.organizacion_id = ?1 AND x.aplica = 1 AND x.revisar <= ?2 AND (x.hasta IS NULL OR x.hasta >= ?3)
           LIMIT ${TOPE}`,
        )
        .bind(org, sumarDias(hoy, 30), hoy),
      db
        .prepare(
          `SELECT 'objetivo' AS tipo, x.id, x.titulo, x.plazo AS fecha, x.responsable_id, r.nombre AS responsable,
             x.estado, 0 AS grave, NULL AS de_tipo, NULL AS de_id
           FROM sgc_objetivos x LEFT JOIN usuarios r ON r.id = x.responsable_id
           WHERE x.organizacion_id = ?1 AND x.estado = 'abierto' AND x.plazo <= ?2 LIMIT ${TOPE}`,
        )
        .bind(org, sumarDias(hoy, 30)),
      // La que se prepara y, si ya se ha hecho la última, la fecha en que toca otra.
      db
        .prepare(
          `SELECT 'revision' AS tipo, x.id, x.titulo, CASE x.estado WHEN 'cerrada' THEN x.proxima ELSE x.fecha END AS fecha,
             x.responsable_id, r.nombre AS responsable, x.estado, 0 AS grave, NULL AS de_tipo, NULL AS de_id
           FROM sgc_revisiones x LEFT JOIN usuarios r ON r.id = x.responsable_id
           WHERE x.organizacion_id = ?1 AND (x.estado = 'preparando' OR (x.estado = 'cerrada' AND x.proxima <= ?2
             AND NOT EXISTS (SELECT 1 FROM sgc_revisiones z WHERE z.organizacion_id = x.organizacion_id
               AND z.estado <> 'descartada' AND z.fecha > x.fecha))) LIMIT ${TOPE}`,
        )
        .bind(org, sumarDias(hoy, 30)),
      // Si ya se ha renovado, el de antes no cuenta.
      db
        .prepare(
          `SELECT 'certificado' AS tipo, x.id, x.titulo, x.valido_hasta AS fecha, NULL AS responsable_id,
             NULL AS responsable, 'caduca' AS estado, 0 AS grave, NULL AS de_tipo, NULL AS de_id
           FROM reconocimientos x WHERE x.organizacion_id = ? AND x.valido_hasta IS NOT NULL AND x.tipo = 'evaluacion'
             AND NOT EXISTS (SELECT 1 FROM reconocimientos z WHERE z.organizacion_id = x.organizacion_id
               AND z.titulo = x.titulo AND z.fecha > x.fecha) LIMIT ${TOPE}`,
        )
        .bind(org),
    ]),
    db
      .prepare(
        `SELECT x.origen, COALESCE(x.gravedad, '') AS gravedad, COALESCE(a.codigo || ' · ' || a.nombre, '') AS maquina,
           COALESCE(p.nombre, '') AS proveedor, COALESCE(ar.nombre, '') AS area
         FROM no_conformidades x LEFT JOIN activos a ON a.id = x.activo_id LEFT JOIN proveedores p ON p.id = x.proveedor_id
         LEFT JOIN calidad_areas ar ON ar.id = x.area_id
         WHERE x.estado <> 'duplicada' AND x.detectada BETWEEN ? AND ? AND ${noConformidadesVisibles(u)} LIMIT 5000`,
      )
      .bind(desde, hoy)
      .all<Record<'origen' | 'gravedad' | 'maquina' | 'proveedor' | 'area', string>>(),
    aparatos
      ? db
          .prepare(
            `SELECT i.id, i.codigo, i.nombre, i.custodio_id, r.nombre AS custodio, i.estado, i.restriccion,
               i.error_maximo, i.regla
             FROM instrumentos i LEFT JOIN usuarios r ON r.id = i.custodio_id
             WHERE i.organizacion_id = ? AND i.estado = 'en_uso' LIMIT 1000`,
          )
          .bind(org)
          .all<
            Aparato & {
              id: number;
              codigo: string;
              nombre: string;
              custodio_id: number | null;
              custodio: string | null;
            }
          >()
      : null,
    aparatos ? actuacionesVivas(db, org) : [],
    ajustesDe(db, org),
  ]);

  const limite = sumarDias(hoy, Number(ajustes.dias_aviso_caducidad));
  const pendientes: Pendiente[] = filas
    .flatMap((r) => r.results)
    .filter((x) => x.tipo !== 'certificado' || x.fecha! <= limite)
    .map(({ estado, grave, de_tipo, de_id, ...x }) => ({
      ...x,
      que: QUE[`${x.tipo}:${estado}`]!,
      grave: grave === 1,
      de: de_tipo && de_id ? { tipo: de_tipo, id: de_id } : null,
    }));
  for (const i of lista?.results ?? []) {
    const a = aptitud(
      i,
      actos.filter((x) => x.instrumento_id === i.id),
      hoy,
    );
    const cerca = a.vence !== null && a.vence <= limite;
    if ((a.aptitud === 'apto' || a.aptitud === 'restringido') && !cerca) continue;
    pendientes.push({
      ...{ tipo: 'aparato', id: i.id, titulo: `${i.codigo} · ${i.nombre}`, fecha: a.vence, de: null },
      que: a.aptitud === 'apto' || a.aptitud === 'restringido' ? 'Le va a caducar la calibración' : a.motivo,
      ...{ responsable_id: i.custodio_id, responsable: i.custodio, grave: a.aptitud === 'no_apto' },
    });
  }
  const por = (k: 'origen' | 'gravedad' | 'maquina' | 'proveedor' | 'area') => {
    const m = new Map<string, number>();
    for (const x of ncs.results) m.set(x[k], (m.get(x[k]) ?? 0) + 1);
    return pareto([...m].map(([clave, valor]) => ({ clave, valor })));
  };
  const salida: OpResponse<'getCalidad'> = {
    ...{ hoy, desde, meses, pendientes: ordenar(pendientes, hoy), no_conformidades: ncs.results.length },
    pareto: {
      origen: por('origen'),
      gravedad: por('gravedad'),
      maquina: por('maquina'),
      proveedor: por('proveedor'),
      area: por('area'),
    },
  };
  return reply<'getCalidad'>(c, salida);
});
