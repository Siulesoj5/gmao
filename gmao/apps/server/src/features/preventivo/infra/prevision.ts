import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { filtroActivos, orgDe, tiene } from '../../../shared/acceso.ts';
import { type OpResponse, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { capacidadPorMes, mesesDesde, type PlanPrevision, primeraFalta, vecesPrevistas } from '../domain/prevision.ts';
import { COLUMNA_HORAS_DIA, COLUMNAS_VENCIMIENTO, sumarDias } from '../domain/vencimiento.ts';

type Prevision = OpResponse<'getPlanesPrevision'>;
interface Fila extends PlanPrevision {
  id: number;
  titulo: string;
  activo_id: number;
  activo_codigo: string;
  activo_nombre: string;
  especialidad: string;
  gama_id: number | null;
  horas: number | null;
  proveedor_id: number | null;
  orden_abierta: number | null;
}

const redondo = (n: number) => Math.round(n * 100) / 100;

/**
 * Los días en que tocará cada plan hasta `hasta`, sin los que hace un proveedor ni la vez que ya tiene orden. Los que van
 * por uso y no se sabe cuánto trabaja su máquina no salen.
 */
export async function revisionesPrevistas(db: D1Database, u: SessionUser, hoy: string, hasta: string) {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.titulo, a.codigo AS activo, a.horas_uso, ${COLUMNAS_VENCIMIENTO}, ${COLUMNA_HORAS_DIA},
         COALESCE(NULLIF(p.especialidad, ''), g.especialidad, '') AS especialidad, g.horas_estimadas AS horas,
         EXISTS (SELECT 1 FROM ordenes o WHERE o.plan_id = p.id AND o.estado NOT IN ('cerrada', 'cancelada')) AS abierta
       FROM planes p JOIN activos a ON a.id = p.activo_id LEFT JOIN gamas g ON g.id = p.gama_id
       WHERE p.activo = 1 AND p.proveedor_id IS NULL AND a.estado != 'baja' AND ${filtroActivos(u)}`,
    )
    .all<
      PlanPrevision & {
        id: number;
        titulo: string;
        activo: string;
        especialidad: string;
        horas: number | null;
        abierta: number;
      }
    >();
  return results.map((f) => ({
    plan_id: f.id,
    titulo: f.titulo,
    activo: f.activo,
    especialidad: f.especialidad,
    horas: f.horas,
    dias: (vecesPrevistas({ ...f, horas_dia: f.horas_dia ?? 0 }, hoy, hasta) ?? []).slice(f.abierta ? 1 : 0),
  }));
}

/** El trabajo y los repuestos que pedirán los planes en uso en los próximos meses. */
export async function prevision(c: Context<AppEnv>, columnas: string, desde: string) {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const cuantos = Number(c.req.query('meses') ?? 6);
  if (!Number.isInteger(cuantos) || cuantos < 1 || cuantos > 12) fail(400, 'La previsión es de 1 a 12 meses');
  const hoy = new Date().toISOString().slice(0, 10);
  const { meses, hasta } = mesesDesde(hoy, cuantos);
  const [{ results: filas }, equipo] = await Promise.all([
    db
      .prepare(
        `SELECT ${columnas}, COALESCE(NULLIF(p.especialidad, ''), g.especialidad, '') AS especialidad,
           g.horas_estimadas AS horas FROM ${desde}
         WHERE p.activo = 1 AND a.estado != 'baja' AND ${filtroActivos(u)} ORDER BY a.codigo, p.titulo`,
      )
      .all<Fila>(),
    db
      .prepare(
        `SELECT COALESCE(SUM(u.horas_semana), 0) AS horas FROM usuarios u JOIN relaciones r ON r.usuario_id = u.id
         WHERE u.activo = 1 AND u.tecnica = 0 AND r.organizacion_id = ? AND r.estado = 'activa'
           AND (r.hasta IS NULL OR r.hasta > datetime('now')) AND r.rol = 'tecnico'`,
      )
      .bind(org)
      .first<{ horas: number }>(),
  ]);

  const planes: Prevision['planes'] = [];
  const sin_uso: Prevision['sin_uso'] = [];
  const horas = meses.map(() => 0);
  const oficios = new Map<string, number[]>();
  /** Los días en que hará falta cada gama. Los de una orden ya abierta no, porque su material está reservado. */
  const porGama = new Map<number, string[]>();
  for (const f of filas) {
    const { id, titulo, activo_id, activo_codigo, activo_nombre, especialidad } = f;
    const quien = { id, titulo, activo_id, activo_codigo, activo_nombre };
    const dias = vecesPrevistas({ ...f, horas_dia: f.horas_dia ?? 0 }, hoy, hasta);
    if (!dias) {
      sin_uso.push(quien);
      continue;
    }
    if (!dias.length) continue;
    const veces = meses.map((m) => dias.filter((d) => d.startsWith(m)).length);
    planes.push({ ...quien, especialidad, horas: f.horas, primera: dias[0]!, veces });
    const oficio = oficios.get(especialidad) ?? meses.map(() => 0);
    // Lo que hace un proveedor no le quita horas al equipo.
    const propias = f.proveedor_id === null ? (f.horas ?? 0) : 0;
    veces.forEach((n, i) => {
      horas[i]! += n * propias;
      oficio[i]! += n * propias;
    });
    oficios.set(especialidad, oficio);
    if (f.gama_id) porGama.set(f.gama_id, [...(porGama.get(f.gama_id) ?? []), ...dias.slice(f.orden_abierta ? 1 : 0)]);
  }

  const capacidad = capacidadPorMes(meses, hoy, equipo?.horas ?? 0);
  return reply<'getPlanesPrevision'>(c, {
    hoy,
    hasta,
    meses: meses.map((mes, i) => ({
      mes,
      veces: planes.reduce((s, p) => s + p.veces[i]!, 0),
      horas: redondo(horas[i]!),
      capacidad: capacidad[i]!,
    })),
    especialidades: [...oficios]
      .map(([especialidad, h]) => ({ especialidad, horas: h.map(redondo) }))
      .filter((e) => e.horas.some((h) => h > 0))
      .sort((a, b) => a.especialidad.localeCompare(b.especialidad, 'es')),
    planes,
    sin_uso,
    repuestos: tiene(u, 'almacen.ver') && u.modulos.almacen ? await repuestos(db, org, porGama) : null,
  });
}

/** Lo que gastarán esas gamas, con lo que queda libre en los almacenes de la organización y lo que ya está pedido. */
async function repuestos(
  db: D1Database,
  org: number,
  porGama: Map<number, string[]>,
): Promise<NonNullable<Prevision['repuestos']>> {
  const { results } = await db
    .prepare(
      `SELECT gr.gama_id, gr.cantidad, r.id, r.codigo, r.descripcion, r.unidad,
         COALESCE((SELECT x.plazo_dias FROM repuesto_proveedores x
           WHERE x.repuesto_id = r.id AND x.proveedor_id = r.proveedor_id ORDER BY x.habitual DESC LIMIT 1), pr.plazo_entrega_dias) AS plazo_dias,
         COALESCE((SELECT SUM(e.cantidad) FROM existencias e JOIN almacenes al ON al.id = e.almacen_id
           WHERE e.repuesto_id = r.id AND al.organizacion_id = ?1), 0)
         - COALESCE((SELECT SUM(MAX(0, x.cantidad - COALESCE((SELECT SUM(-m.cantidad) FROM movimientos m
               WHERE m.orden_id = x.orden_id AND m.repuesto_id = x.repuesto_id), 0)))
             FROM orden_reservas x JOIN ordenes o ON o.id = x.orden_id JOIN activos ao ON ao.id = o.activo_id
             WHERE x.repuesto_id = r.id AND ao.organizacion_id = ?1
               AND o.estado IN ('pendiente', 'asignada', 'en_curso', 'en_espera')), 0) AS disponible,
         COALESCE((SELECT SUM(MAX(0, l.cantidad - l.recibida)) FROM pedido_lineas l JOIN pedidos x ON x.id = l.pedido_id
           WHERE l.repuesto_id = r.id AND x.organizacion_id = ?1 AND x.estado IN ('pedido', 'parcial')), 0) AS en_camino
       FROM gama_repuestos gr JOIN repuestos r ON r.id = gr.repuesto_id
       LEFT JOIN proveedores pr ON pr.id = r.proveedor_id ORDER BY r.codigo`,
    )
    .bind(org)
    .all<{
      gama_id: number;
      cantidad: number;
      id: number;
      codigo: string;
      descripcion: string;
      unidad: string;
      plazo_dias: number | null;
      disponible: number;
      en_camino: number;
    }>();
  const usos = new Map<number, { fecha: string; cantidad: number }[]>();
  for (const { id, gama_id, cantidad } of results)
    usos.set(id, [...(usos.get(id) ?? []), ...(porGama.get(gama_id) ?? []).map((fecha) => ({ fecha, cantidad }))]);
  const unicos = [...new Map(results.map((r) => [r.id, r])).values()];
  return unicos
    .filter((r) => usos.get(r.id)!.length)
    .map(({ id, codigo, descripcion, unidad, plazo_dias, disponible, en_camino }) => {
      const suyos = usos.get(id)!;
      const necesario = redondo(suyos.reduce((s, x) => s + x.cantidad, 0));
      const falta_el = primeraFalta(suyos, disponible + en_camino);
      return {
        ...{ id, codigo, descripcion, unidad, necesario, disponible: redondo(disponible), en_camino },
        faltan: redondo(Math.max(0, necesario - disponible - en_camino)),
        falta_el,
        pedir_antes: falta_el && plazo_dias !== null ? sumarDias(falta_el, -plazo_dias) : null,
      };
    })
    .sort((a, b) => Number(!a.falta_el) - Number(!b.falta_el) || (a.falta_el ?? '').localeCompare(b.falta_el ?? ''));
}
