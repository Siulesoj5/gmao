import { SQL_COSTE_TOTAL } from '../../costes/domain/coste.ts';
import {
  type Definicion,
  type Medida,
  percentil,
  resultado,
  resultadoPropio,
  type Resultado,
} from '../domain/catalogo.ts';
import type { Valores } from '../domain/cifras.ts';

/** Averías del periodo (?1 a ?2): correctivas terminadas o cerradas. Seguir una avería en otra orden no es otra avería. */
export const FALLOS = `o.tipo = 'correctiva' AND o.sigue_a IS NULL AND o.parte_de IS NULL AND o.estado IN ('terminada', 'cerrada')
  AND substr(o.fin, 1, 10) BETWEEN ?1 AND ?2`;
/** Órdenes que el día ?2 seguían sin terminar. */
export const SIN_TERMINAR = `o.estado <> 'cancelada' AND substr(o.creada, 1, 10) <= ?2
  AND (o.fin IS NULL OR substr(o.fin, 1, 10) > ?2)`;
/** Averías cuyo plazo para resolverlas acababa en el periodo. */
export const PLAZOS = `h.hito = 'resolver' AND h.sustituido IS NULL AND o.estado <> 'cancelada'
  AND substr(h.vence, 1, 10) BETWEEN ?1 AND ?2`;
export const RESUELTA_A_TIEMPO = `(o.fin IS NOT NULL AND unixepoch(o.fin) <= unixepoch(h.vence))`;
export const TOCABAN = `o.plan_id IS NOT NULL AND o.plan_limite BETWEEN ?1 AND ?2`;
export const HECHA_A_TIEMPO = `(o.estado IN ('terminada', 'cerrada') AND substr(o.fin, 1, 10) <= o.plan_limite)`;

export interface Ambito {
  desde: string;
  hasta: string;
  activo: number | null;
  organizacion: number;
  /** Qué máquinas se ven, en SQL con el alias `a`. */
  maquinas: string;
  /** ¿Es solo una parte de la organización? Entonces no cuenta lo que no es de ninguna máquina. */
  parte?: boolean;
  /** Solo las definiciones que se pueden ver. */
  definiciones: readonly Definicion[];
}

/** Todas las cifras a la vez, para que salgan de la misma foto. Cada indicador que no se puede ver, ni se devuelve. */
export async function medir(db: D1Database, x: Ambito): Promise<Map<string, Resultado>> {
  const org = Math.trunc(x.organizacion);
  const maquina = `${x.maquinas} AND (?3 IS NULL OR a.id = ?3)`;
  const sinO = `x.organizacion_id = ${org} AND (${x.parte ? '0' : 'x.activo_id IS NULL'} OR ${x.maquinas}) AND (?3 IS NULL OR x.activo_id = ?3)`;
  const con = (sql: string) => db.prepare(sql).bind(x.desde, x.hasta, x.activo);
  const fila = `SELECT ?1 AS _1, ?2 AS _2, ?3 AS _3`;
  const [uso, paradas, trabajo, plazo, pendiente, plan, nc, ac, al] = await db.batch<Record<string, number>>([
    con(`SELECT COALESCE(SUM(u.horas), 0) AS horas FROM usos u JOIN activos a ON a.id = u.activo_id
         WHERE u.fecha BETWEEN ?1 AND ?2 AND ${maquina}`),
    con(`SELECT o.horas_parada AS horas FROM ordenes o JOIN activos a ON a.id = o.activo_id
         WHERE ${FALLOS} AND ${maquina} ORDER BY o.horas_parada`),
    con(`SELECT COALESCE(SUM(CASE WHEN o.tipo = 'preventiva' THEN o.horas_trabajo END), 0) AS preventivo,
           COALESCE(SUM(o.horas_trabajo), 0) AS total, COUNT(o.horas_trabajo) AS con, COUNT(*) AS n,
           COALESCE(SUM(${SQL_COSTE_TOTAL}), 0) AS coste
         FROM ordenes o JOIN activos a ON a.id = o.activo_id
         WHERE o.estado IN ('terminada', 'cerrada') AND substr(o.fin, 1, 10) BETWEEN ?1 AND ?2 AND ${maquina}`),
    con(`SELECT COUNT(*) AS n, COALESCE(SUM(${RESUELTA_A_TIEMPO}), 0) AS bien
         FROM orden_plazos h JOIN ordenes o ON o.id = h.orden_id JOIN activos a ON a.id = o.activo_id
         WHERE ${PLAZOS} AND o.tipo = 'correctiva' AND ${maquina}`),
    con(`SELECT COUNT(*) AS n, COUNT(o.horas_estimadas) AS con, COALESCE(SUM(o.horas_estimadas), 0) AS horas
         FROM ordenes o JOIN activos a ON a.id = o.activo_id WHERE ${SIN_TERMINAR} AND ${maquina}`),
    con(`SELECT COUNT(*) AS n, COALESCE(SUM(${HECHA_A_TIEMPO}), 0) AS bien,
           COALESCE(SUM(o.estado = 'cancelada'), 0) AS canceladas
         FROM ordenes o JOIN activos a ON a.id = o.activo_id WHERE ${TOCABAN} AND ${maquina}`),
    con(`SELECT COALESCE(SUM(substr(x.creado, 1, 10) <= ?2 AND (x.cerrada IS NULL OR substr(x.cerrada, 1, 10) > ?2)), 0)
             AS abiertas,
           COALESCE(SUM(x.fecha_objetivo BETWEEN ?1 AND ?2), 0) AS n,
           COALESCE(SUM(x.fecha_objetivo BETWEEN ?1 AND ?2 AND substr(x.cerrada, 1, 10) <= x.fecha_objetivo), 0) AS bien
         FROM no_conformidades x LEFT JOIN activos a ON a.id = x.activo_id WHERE x.estado <> 'duplicada' AND ${sinO}`),
    con(`WITH q AS (${fila}) SELECT COUNT(*) AS n, COALESCE(SUM(x.eficacia <> ''), 0) AS con,
           COALESCE(SUM(x.eficacia = 'eficaz'), 0) AS bien
         FROM q, acciones x WHERE x.estado = 'hecha' AND substr(x.hecha, 1, 10) BETWEEN ?1 AND ?2
           AND x.organizacion_id = ${org}`),
    con(`WITH q AS (${fila}) SELECT COUNT(*) AS n, COALESCE(SUM(l.contada = l.habia), 0) AS bien
         FROM q, almacenes al JOIN recuentos r ON r.almacen_id = al.id JOIN recuento_lineas l ON l.recuento_id = r.id
         WHERE al.organizacion_id = ${org} AND l.contada IS NOT NULL AND substr(l.contada_en, 1, 10) BETWEEN ?1 AND ?2`),
  ]);
  const de = (r: D1Result<Record<string, number>> | undefined, k: string) => Number(r?.results[0]?.[k] ?? 0);
  const horas = de(uso, 'horas');
  const duraciones = paradas!.results.map((r) => r['horas'] as number | null).filter((h) => h !== null);
  const fallos = paradas!.results.length;
  const parada = duraciones.reduce((s, h) => s + h, 0);
  const coste = de(trabajo, 'coste');
  const cobParada = { con: duraciones.length, de: fallos };
  const c = (nombre: string, valor: number) => ({ nombre, valor: Math.round(valor * 100) / 100 });
  const cUso = c('Horas de uso', horas);
  const cFallos = c('Averías terminadas', fallos);
  const cParada = c('Horas de parada', parada);

  const m: Record<string, Medida> = {
    mtbf: { numerador: horas, denominador: horas > 0 ? fallos : 0, componentes: [cUso, cFallos] },
    mttr: {
      ...{ numerador: parada, denominador: duraciones.length, cobertura: cobParada },
      componentes: [cParada, cFallos, c('Con horas de parada apuntadas', duraciones.length)],
    },
    parada_mediana: {
      ...{ numerador: percentil(duraciones, 0.5) ?? 0, denominador: null },
      cobertura: fallos ? cobParada : { con: 0, de: 1 },
      componentes: [
        c('Averías con horas de parada', duraciones.length),
        c('9 de cada 10 no pasan de (h)', percentil(duraciones, 0.9) ?? 0),
        c('La más larga (h)', duraciones.at(-1) ?? 0),
      ],
    },
    disponibilidad: {
      ...{ numerador: horas, denominador: horas > 0 ? horas + parada : 0, por: 100, componentes: [cUso, cParada] },
      ...(duraciones.length ? { cobertura: cobParada } : {}),
    },
    tasa_fallos: { numerador: fallos, denominador: horas, por: 1000, componentes: [cFallos, cUso] },
    plazo_averias: {
      ...{ numerador: de(plazo, 'bien'), denominador: de(plazo, 'n'), por: 100 },
      componentes: [c('A tiempo', de(plazo, 'bien')), c('Con el plazo en el periodo', de(plazo, 'n'))],
    },
    pendientes: { numerador: de(pendiente, 'n'), denominador: null, componentes: [] },
    carga_pendiente: {
      ...{ numerador: de(pendiente, 'horas'), denominador: null },
      cobertura: { con: de(pendiente, 'con'), de: de(pendiente, 'n') },
      componentes: [c('Órdenes sin terminar', de(pendiente, 'n')), c('Con horas previstas', de(pendiente, 'con'))],
    },
    preventivo: {
      ...{ numerador: de(trabajo, 'preventivo'), denominador: de(trabajo, 'total'), por: 100 },
      cobertura: { con: de(trabajo, 'con'), de: de(trabajo, 'n') },
      componentes: [
        c('Horas en preventivo', de(trabajo, 'preventivo')),
        c('Horas en total', de(trabajo, 'total')),
        c('Órdenes terminadas', de(trabajo, 'n')),
      ],
    },
    cumplimiento: {
      ...{ numerador: de(plan, 'bien'), denominador: de(plan, 'n'), por: 100 },
      componentes: [
        c('A tiempo', de(plan, 'bien')),
        c('Había que hacer', de(plan, 'n')),
        c('Canceladas', de(plan, 'canceladas')),
      ],
    },
    coste: { numerador: coste, denominador: null, componentes: [c('Órdenes terminadas', de(trabajo, 'n'))] },
    coste_hora: { numerador: coste, denominador: horas, componentes: [c('Coste (€)', coste), cUso] },
    nc_abiertas: { numerador: de(nc, 'abiertas'), denominador: null, componentes: [] },
    nc_a_tiempo: {
      ...{ numerador: de(nc, 'bien'), denominador: de(nc, 'n'), por: 100 },
      componentes: [c('A tiempo', de(nc, 'bien')), c('Con la fecha en el periodo', de(nc, 'n'))],
    },
    acciones_eficaces: {
      ...{ numerador: de(ac, 'bien'), denominador: de(ac, 'con'), por: 100 },
      cobertura: { con: de(ac, 'con'), de: de(ac, 'n') },
      componentes: [c('Han funcionado', de(ac, 'bien')), c('Hechas', de(ac, 'n')), c('Comprobadas', de(ac, 'con'))],
    },
    exactitud_almacen: {
      ...{ numerador: de(al, 'bien'), denominador: de(al, 'n'), por: 100 },
      componentes: [c('Cuadran', de(al, 'bien')), c('Contados', de(al, 'n'))],
    },
  };
  const cobTrabajo = { con: de(trabajo, 'con'), de: de(trabajo, 'n') };
  const v: Valores = {
    horas_uso: { valor: horas },
    averias: { valor: fallos },
    averias_con_parada: { valor: duraciones.length },
    horas_parada: { valor: parada, cobertura: cobParada },
    ordenes_terminadas: { valor: de(trabajo, 'n') },
    horas_trabajo: { valor: de(trabajo, 'total'), cobertura: cobTrabajo },
    horas_preventivo: { valor: de(trabajo, 'preventivo'), cobertura: cobTrabajo },
    coste: { valor: coste },
    averias_con_plazo: { valor: de(plazo, 'n') },
    averias_a_tiempo: { valor: de(plazo, 'bien') },
    ordenes_pendientes: { valor: de(pendiente, 'n') },
    horas_pendientes: {
      valor: de(pendiente, 'horas'),
      cobertura: { con: de(pendiente, 'con'), de: de(pendiente, 'n') },
    },
    preventivas: { valor: de(plan, 'n') },
    preventivas_a_tiempo: { valor: de(plan, 'bien') },
    preventivas_canceladas: { valor: de(plan, 'canceladas') },
    nc_abiertas: { valor: de(nc, 'abiertas') },
    nc_con_fecha: { valor: de(nc, 'n') },
    nc_a_tiempo: { valor: de(nc, 'bien') },
    acciones_comprobadas: { valor: de(ac, 'con'), cobertura: { con: de(ac, 'con'), de: de(ac, 'n') } },
    acciones_eficaces: { valor: de(ac, 'bien'), cobertura: { con: de(ac, 'con'), de: de(ac, 'n') } },
    articulos_contados: { valor: de(al, 'n') },
    articulos_que_cuadran: { valor: de(al, 'bien') },
  };
  return new Map(
    x.definiciones
      .filter((d) => (x.activo === null && !x.parte) || d.por_maquina)
      .map((d) => [d.codigo, d.propia ? resultadoPropio(d, d.propia, v) : resultado(d, m[d.codigo]!)] as const),
  );
}

/** De quién puede ser un objetivo. */
export interface Dueno {
  tipo: 'activo' | 'ubicacion';
  id: number;
  nombre: string;
}
export interface Objetivo {
  indicador: string;
  meta: number;
  limite: number | null;
  /** Con dos valores, el de arriba. */
  hasta: number | null;
  desde: string;
  motivo: string;
  meses: number;
  /** De quién es, si no es de lo que se está mirando. */
  de: string | null;
}
type Fila = Omit<Objetivo, 'meta' | 'de'> & {
  meta: number | null;
  activo_id: number | null;
  ubicacion_id: number | null;
};
/**
 * El objetivo de cada indicador que valía ese día. `cadena`: la máquina o el sitio que se mira y en los que está, del
 * más cercano al más lejano. Vale el primero que tenga uno y, si no, el de la organización.
 */
export async function objetivosDe(
  db: D1Database,
  org: number,
  dia: string,
  cadena: readonly Dueno[] = [],
): Promise<Map<string, Objetivo>> {
  const { results } = await db
    .prepare(
      `SELECT indicador, meta, limite, hasta, desde, motivo, meses, activo_id, ubicacion_id FROM indicador_objetivos
       WHERE organizacion_id = ? AND desde <= ? ORDER BY desde, id`,
    )
    .bind(org, dia)
    .all<Fila>();
  const m = new Map<string, Objetivo>();
  const nivel = (x: Fila) => {
    if (x.activo_id === null && x.ubicacion_id === null) return cadena.length;
    return cadena.findIndex((c) => c.id === (c.tipo === 'activo' ? x.activo_id : x.ubicacion_id));
  };
  // De lo más lejano a lo más cercano: lo cercano tapa lo lejano. Uno quitado deja ver el de más arriba.
  for (let n = cadena.length; n >= 0; n--) {
    const ultimos = new Map(results.filter((x) => nivel(x) === n).map((x) => [x.indicador, x]));
    for (const x of ultimos.values()) {
      if (x.meta === null) continue;
      m.set(x.indicador, {
        ...{
          indicador: x.indicador,
          meta: x.meta,
          limite: x.limite,
          hasta: x.hasta,
          desde: x.desde,
          motivo: x.motivo,
          meses: x.meses,
        },
        de: n === 0 ? null : (cadena[n]?.nombre ?? 'toda la organización'),
      });
    }
  }
  return m;
}
