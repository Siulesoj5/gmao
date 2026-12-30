import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos } from '../../../shared/acceso.ts';
import { reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate, oneOf } from '../../../shared/http.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { indicadores as calcular } from '../domain/kpi.ts';
import { pareto } from '../domain/pareto.ts';
import { SQL_COSTE_TOTAL } from '../../costes/domain/coste.ts';

/** Gráficas e indicadores de mantenimiento. Se monta en /api/indicadores. */
export const indicadores = new Hono<AppEnv>();
indicadores.use('*', conPermiso('indicadores.ver'));

const DIMENSIONES = {
  activo: "a.codigo || ' · ' || a.nombre",
  clase: "COALESCE(cl.nombre, 'Sin clase')",
  elemento: "COALESCE(cl.nombre || ' › ' || su.nombre || ' › ' || e.nombre, 'Sin clasificar')",
  modo: "COALESCE(o.modo || ' · ' || m.nombre, 'Sin clasificar')",
  mecanismo: "COALESCE(o.mecanismo || ' · ' || me.nombre, 'Sin clasificar')",
  causa: "COALESCE(o.causa || ' · ' || ca.nombre, 'Sin clasificar')",
} as const;
const MEDIDAS = {
  numero: 'COUNT(*)',
  horas_parada: 'COALESCE(SUM(o.horas_parada), 0)',
  // Mano de obra propia, materiales y servicios externos.
  coste: `COALESCE(SUM(${SQL_COSTE_TOTAL}), 0)`,
} as const;

/** El periodo pedido (por defecto, los últimos 365 días) y, si llega, la máquina. */
function periodo(c: { req: { query(k: string): string | undefined } }) {
  const hasta = c.req.query('hasta')
    ? (isoDate(c.req.query('hasta')) ?? fail(400, 'Fecha «hasta» no válida'))
    : new Date().toISOString().slice(0, 10);
  const desde = c.req.query('desde')
    ? (isoDate(c.req.query('desde')) ?? fail(400, 'Fecha «desde» no válida'))
    : sumarDias(hasta, -365);
  if (desde > hasta) fail(400, 'La fecha «desde» va antes que «hasta»');
  const activoId = Number(c.req.query('activo_id')) || null;
  return { desde, hasta, activoId };
}

// Fallos del periodo: correctivas terminadas o cerradas, por la fecha en que se terminaron.
// Terminar en otra orden lo que quedó de una avería no es otra avería.
const FALLOS = `o.tipo = 'correctiva' AND o.sigue_a IS NULL AND o.estado IN ('terminada', 'cerrada') AND substr(o.fin, 1, 10) BETWEEN ? AND ?`;

indicadores.get('/pareto', async (c) => {
  const dimension = oneOf(
    c.req.query('dimension') ?? 'activo',
    Object.keys(DIMENSIONES) as (keyof typeof DIMENSIONES)[],
    'Dimensión',
  );
  const medida = oneOf(c.req.query('medida') ?? 'numero', Object.keys(MEDIDAS) as (keyof typeof MEDIDAS)[], 'Medida');
  const p = periodo(c);
  const { results } = await c.env.DB.prepare(
    `SELECT ${DIMENSIONES[dimension]} AS clave, ${MEDIDAS[medida]} AS valor
     FROM ordenes o JOIN activos a ON a.id = o.activo_id
     LEFT JOIN tax_clases cl ON cl.id = a.clase_id
     LEFT JOIN tax_elementos e ON e.id = o.elemento_id LEFT JOIN tax_subunidades su ON su.id = e.subunidad_id
     LEFT JOIN tax_modos m ON m.codigo = o.modo LEFT JOIN tax_mecanismos me ON me.codigo = o.mecanismo
     LEFT JOIN tax_causas ca ON ca.codigo = o.causa
     WHERE ${FALLOS} AND ${filtroActivos(c.get('user'))} AND (? IS NULL OR o.activo_id = ?) GROUP BY 1`,
  )
    .bind(p.desde, p.hasta, p.activoId, p.activoId)
    .all<{ clave: string; valor: number }>();
  return reply<'getIndicadoresPareto'>(c, { ...p, dimension, medida, barras: pareto(results) });
});

indicadores.get('/resumen', async (c) => {
  const p = periodo(c);
  const db = c.env.DB;
  const visibles = `activo_id IN (SELECT a.id FROM activos a WHERE ${filtroActivos(c.get('user'))})`;
  const [uso, fallos, trabajo] = await Promise.all([
    db
      .prepare(
        `SELECT COALESCE(SUM(horas), 0) AS h FROM usos WHERE fecha BETWEEN ? AND ? AND ${visibles}
           AND (? IS NULL OR activo_id = ?)`,
      )
      .bind(p.desde, p.hasta, p.activoId, p.activoId)
      .first<{ h: number }>(),
    db
      .prepare(
        `SELECT COUNT(*) AS n, COALESCE(SUM(o.horas_parada), 0) AS parada FROM ordenes o WHERE ${FALLOS}
           AND o.${visibles} AND (? IS NULL OR o.activo_id = ?)`,
      )
      .bind(p.desde, p.hasta, p.activoId, p.activoId)
      .first<{ n: number; parada: number }>(),
    db
      .prepare(
        `SELECT COALESCE(SUM(CASE WHEN o.tipo = 'preventiva' THEN o.horas_trabajo END), 0) AS prev,
           COALESCE(SUM(o.horas_trabajo), 0) AS total
         FROM ordenes o WHERE o.estado IN ('terminada', 'cerrada') AND substr(o.fin, 1, 10) BETWEEN ? AND ?
           AND o.${visibles} AND (? IS NULL OR o.activo_id = ?)`,
      )
      .bind(p.desde, p.hasta, p.activoId, p.activoId)
      .first<{ prev: number; total: number }>(),
  ]);
  const datos = {
    horasFuncionamiento: uso?.h ?? 0,
    fallos: fallos?.n ?? 0,
    horasParadaFallos: fallos?.parada ?? 0,
    horasTrabajoPreventivo: trabajo?.prev ?? 0,
    horasTrabajoTotal: trabajo?.total ?? 0,
  };
  return reply<'getIndicadoresResumen'>(c, {
    ...p,
    horas_funcionamiento: datos.horasFuncionamiento,
    fallos: datos.fallos,
    horas_parada: datos.horasParadaFallos,
    ...calcular(datos),
  });
});

/**
 * Disponibilidad de cada máquina visible en el periodo, con la misma fórmula que el resumen (UNE-EN 13306:2018, ver
 * domain/kpi.ts): horas de uso / (horas de uso + horas de parada por fallo). Dos consultas agrupadas por máquina, no
 * una por máquina.
 */
indicadores.get('/disponibilidad', async (c) => {
  const { desde, hasta } = periodo(c);
  const db = c.env.DB;
  const filtro = filtroActivos(c.get('user'));
  const [usos, paradas] = await Promise.all([
    db
      .prepare(
        `SELECT u.activo_id AS id, COALESCE(SUM(u.horas), 0) AS h FROM usos u JOIN activos a ON a.id = u.activo_id
         WHERE u.fecha BETWEEN ? AND ? AND ${filtro} GROUP BY u.activo_id`,
      )
      .bind(desde, hasta)
      .all<{ id: number; h: number }>(),
    db
      .prepare(
        `SELECT o.activo_id AS id, COALESCE(SUM(o.horas_parada), 0) AS h FROM ordenes o
         JOIN activos a ON a.id = o.activo_id WHERE ${FALLOS} AND ${filtro} GROUP BY o.activo_id`,
      )
      .bind(desde, hasta)
      .all<{ id: number; h: number }>(),
  ]);
  const porMaquina: Record<number, { uso: number; parada: number }> = {};
  for (const u of usos.results) porMaquina[u.id] = { uso: u.h, parada: 0 };
  for (const p of paradas.results) (porMaquina[p.id] ??= { uso: 0, parada: 0 }).parada = p.h;
  const maquinas = Object.entries(porMaquina).map(([id, m]) => {
    const { disponibilidad } = calcular({
      horasFuncionamiento: m.uso,
      fallos: 0,
      horasParadaFallos: m.parada,
      horasTrabajoPreventivo: 0,
      horasTrabajoTotal: 0,
    });
    return { activo_id: Number(id), horas_funcionamiento: m.uso, horas_parada: m.parada, disponibilidad };
  });
  return reply<'getIndicadoresDisponibilidad'>(c, { desde, hasta, maquinas });
});
