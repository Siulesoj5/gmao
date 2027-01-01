import { SIGUE_MAL } from '../../ordenes/infra/respuesta.ts';
import { Hono } from 'hono';
import { VENCE } from '../../atencion/infra/plazos.ts';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos } from '../../../shared/acceso.ts';
import { manoObraSql } from '../../costes/domain/coste.ts';
import { type OpResponse, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate } from '../../../shared/http.ts';
import { esRepetitiva, horasEntre, media, tiempoEntreFallos } from '../domain/historial.ts';

type Averia = OpResponse<'getAverias'>['filas'][number];
interface FilaSql extends Omit<Averia, 'tbf_horas' | 'repetitiva' | 'coste_total'> {
  horas_anterior: number | null;
  horas_anterior_mismo_elemento: number | null;
  anterior_mismo_elemento: string | null;
}

/**
 * Mantenimiento correctivo: el historial de averías y el panel del correctivo (lo que está abierto, tiempos y
 * averías repetitivas). Se monta en /api (rutas /averias y /correctivo).
 */
export const correctivo = new Hono<AppEnv>();
correctivo.use('/averias', conPermiso('ordenes.ver_todas'));
correctivo.use('/correctivo', conPermiso('ordenes.ver_todas'));

// Todas las averías (correctivas no rechazadas) con la anterior de su máquina y la anterior del mismo elemento.
// Se calcula sobre todas antes de filtrar, para que el tiempo entre fallos no dependa del filtro.
const CON_ANTERIOR = `WITH f AS (
  SELECT o.*,
    LAG(o.horas_uso_fallo) OVER (PARTITION BY o.activo_id ORDER BY o.creada, o.id) AS horas_anterior,
    LAG(o.horas_uso_fallo) OVER (PARTITION BY o.activo_id, o.elemento_id ORDER BY o.creada, o.id)
      AS horas_anterior_mismo_elemento,
    LAG(o.creada) OVER (PARTITION BY o.activo_id, o.elemento_id ORDER BY o.creada, o.id) AS anterior_mismo_elemento
  FROM ordenes o WHERE o.tipo = 'correctiva' AND o.sigue_a IS NULL AND o.parte_de IS NULL AND o.estado != 'cancelada')`;

correctivo.get('/averias', async (c) => {
  const q = (k: string) => c.req.query(k) || null;
  const fecha = (k: string) => (q(k) ? (isoDate(q(k)) ?? fail(400, `Fecha «${k}» no válida`)) : null);
  const num = (k: string) => Number(q(k)) || null;
  const desde = fecha('desde');
  const hasta = fecha('hasta');
  const texto = q('q') ? `%${q('q')!.toLowerCase()}%` : null;
  const { results } = await c.env.DB.prepare(
    `${CON_ANTERIOR}
     SELECT f.id, f.creada, f.inicio, f.fin, f.estado, f.modalidad, f.prioridad, f.activo_id, a.codigo AS activo_codigo,
       a.nombre AS activo_nombre, cl.nombre AS clase, f.titulo, f.elemento_id,
       CASE WHEN e.id IS NULL THEN NULL ELSE su.nombre || ' › ' || e.nombre END AS elemento,
       f.modo, m.nombre AS modo_nombre, f.mecanismo, me.nombre AS mecanismo_nombre, f.causa, ca.nombre AS causa_nombre,
       f.deteccion, de.nombre AS deteccion_nombre, f.horas_parada, f.horas_trabajo, f.coste_materiales,
       f.coste_externo, round(${manoObraSql('f')}, 2) AS coste_mano_obra, f.horas_uso_fallo,
       pu.nombre AS asignado, pr.nombre AS proveedor, f.trabajo_realizado, f.horas_anterior,
       f.horas_anterior_mismo_elemento, f.anterior_mismo_elemento
     FROM f JOIN activos a ON a.id = f.activo_id LEFT JOIN tax_clases cl ON cl.id = a.clase_id
     LEFT JOIN tax_elementos e ON e.id = f.elemento_id LEFT JOIN tax_subunidades su ON su.id = e.subunidad_id
     LEFT JOIN tax_modos m ON m.codigo = f.modo LEFT JOIN tax_mecanismos me ON me.codigo = f.mecanismo
     LEFT JOIN tax_causas ca ON ca.codigo = f.causa LEFT JOIN tax_deteccion de ON de.codigo = f.deteccion
     LEFT JOIN usuarios pu ON pu.id = f.asignado_id LEFT JOIN proveedores pr ON pr.id = f.proveedor_id
     WHERE ${filtroActivos(c.get('user'))}
       AND (? IS NULL OR f.activo_id = ?) AND (? IS NULL OR a.clase_id = ?) AND (? IS NULL OR f.elemento_id = ?)
       AND (? IS NULL OR f.modo = ?) AND (? IS NULL OR f.causa = ?)
       AND (? IS NULL OR substr(f.creada, 1, 10) >= ?) AND (? IS NULL OR substr(f.creada, 1, 10) <= ?)
       AND (? IS NULL OR lower(f.titulo || ' ' || f.descripcion || ' ' || f.trabajo_realizado) LIKE ?)
     ORDER BY f.creada DESC, f.id DESC LIMIT 2000`,
  )
    .bind(
      ...[num('activo_id'), num('clase_id'), num('elemento_id'), q('modo'), q('causa'), desde, hasta, texto].flatMap(
        (v) => [v, v],
      ),
    )
    .all<FilaSql>();
  const filas: Averia[] = results.map(
    ({ horas_anterior, horas_anterior_mismo_elemento, anterior_mismo_elemento, ...f }) => ({
      ...f,
      // Con un elemento elegido, el tiempo entre fallos es el de ese elemento, no el de toda la máquina.
      tbf_horas: tiempoEntreFallos(
        f.horas_uso_fallo,
        num('elemento_id') ? horas_anterior_mismo_elemento : horas_anterior,
      ),
      repetitiva: esRepetitiva(f.elemento_id, f.creada, anterior_mismo_elemento),
      coste_total:
        Math.round(((f.coste_materiales ?? 0) + (f.coste_externo ?? 0) + (f.coste_mano_obra ?? 0)) * 100) / 100,
    }),
  );
  const vistas = c.req.query('repetitivas') === '1' ? filas.filter((f) => f.repetitiva) : filas;
  return reply<'getAverias'>(c, {
    filas: vistas,
    resumen: {
      averias: vistas.length,
      horas_parada: Math.round(vistas.reduce((s, f) => s + (f.horas_parada ?? 0), 0) * 10) / 10,
      coste_total: Math.round(vistas.reduce((s, f) => s + f.coste_total, 0) * 100) / 100,
      repetitivas: vistas.filter((f) => f.repetitiva).length,
      tbf_medio_horas: media(vistas.map((f) => f.tbf_horas)),
      parada_media_horas: media(vistas.map((f) => f.horas_parada)),
    },
  });
});

/** Panel del correctivo: lo abierto por estado, los tiempos de los últimos 12 meses y las averías repetitivas. */
correctivo.get('/correctivo', async (c) => {
  const db = c.env.DB;
  const visibles = filtroActivos(c.get('user'));
  const [abiertas, cerradas, repetitivas, pasados] = await Promise.all([
    db
      .prepare(
        `SELECT o.id, o.creada, o.estado, o.prioridad, o.riesgo, ${VENCE} AS vence, o.modalidad, o.activo_id, a.codigo AS activo_codigo,
           a.nombre AS activo_nombre, a.criticidad, a.estado AS activo_estado, o.titulo, p.nombre AS asignado, o.asignado_id,
           round(julianday('now') - julianday(o.creada), 1) AS dias_abierta, ${SIGUE_MAL('o.id')} AS sigue_mal
         FROM ordenes o JOIN activos a ON a.id = o.activo_id LEFT JOIN usuarios p ON p.id = o.asignado_id
         WHERE o.tipo = 'correctiva' AND o.estado NOT IN ('cerrada', 'cancelada') AND ${visibles}
         ORDER BY o.prioridad, o.creada`,
      )
      .all<Omit<OpResponse<'getCorrectivo'>['abiertas'][number], 'sigue_mal'> & { sigue_mal: 0 | 1 }>(),
    db
      .prepare(
        `SELECT o.creada, o.inicio, o.modalidad, o.horas_parada, o.coste_materiales, o.coste_externo FROM ordenes o
         JOIN activos a ON a.id = o.activo_id
         WHERE o.tipo = 'correctiva' AND o.estado IN ('terminada', 'cerrada') AND o.fin >= datetime('now', '-365 days')
           AND ${visibles}`,
      )
      .all<{
        creada: string;
        inicio: string | null;
        modalidad: string;
        horas_parada: number | null;
        coste_materiales: number | null;
        coste_externo: number | null;
      }>(),
    db
      .prepare(
        `SELECT o.activo_id, a.codigo AS activo_codigo, o.elemento_id, su.nombre || ' › ' || e.nombre AS elemento,
           COUNT(*) AS averias, MAX(o.creada) AS ultima
         FROM ordenes o JOIN activos a ON a.id = o.activo_id JOIN tax_elementos e ON e.id = o.elemento_id
         JOIN tax_subunidades su ON su.id = e.subunidad_id
         WHERE o.tipo = 'correctiva' AND o.sigue_a IS NULL AND o.parte_de IS NULL AND o.estado != 'cancelada' AND o.creada >= datetime('now', '-365 days')
           AND ${visibles}
         GROUP BY o.activo_id, o.elemento_id HAVING COUNT(*) >= 2 ORDER BY averias DESC, ultima DESC LIMIT 10`,
      )
      .all<OpResponse<'getCorrectivo'>['repetitivas'][number]>(),
    db
      .prepare(
        `SELECT o.id, o.titulo, a.codigo AS activo_codigo, r.area, p.nombre AS persona, r.creado FROM orden_rechazos r
         JOIN ordenes o ON o.id = r.orden_id JOIN activos a ON a.id = o.activo_id
         LEFT JOIN usuarios p ON p.id = r.persona_id
         WHERE r.motivo = 'otra_area' AND r.recibido IS NULL AND o.estado = 'cancelada' AND ${visibles}
         ORDER BY r.creado LIMIT 200`,
      )
      .all<OpResponse<'getCorrectivo'>['pasados'][number]>(),
  ]);
  const por_estado: Record<string, number> = {};
  for (const o of abiertas.results) por_estado[o.estado] = (por_estado[o.estado] ?? 0) + 1;
  const r = cerradas.results;
  return reply<'getCorrectivo'>(c, {
    por_estado,
    abiertas: abiertas.results.map((o) => ({ ...o, sigue_mal: o.sigue_mal === 1 })),
    pasados: pasados.results,
    ultimos_12_meses: {
      averias: r.length,
      inmediatas: r.filter((o) => o.modalidad === 'inmediato').length,
      diferidas: r.filter((o) => o.modalidad === 'diferido').length,
      horas_hasta_empezar: media(r.map((o) => (o.inicio ? horasEntre(o.creada, o.inicio) : null))),
      parada_media_horas: media(r.map((o) => o.horas_parada)),
      horas_parada: Math.round(r.reduce((s, o) => s + (o.horas_parada ?? 0), 0) * 10) / 10,
      coste: Math.round(r.reduce((s, o) => s + (o.coste_materiales ?? 0) + (o.coste_externo ?? 0), 0) * 100) / 100,
    },
    repetitivas: repetitivas.results,
  });
});
