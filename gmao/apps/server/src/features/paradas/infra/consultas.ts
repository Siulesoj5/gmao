import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe } from '../../../shared/acceso.ts';
import type { OpResponse } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { param } from '../../../shared/http.ts';
import { calcular, type Dependencia, horasQueCaben, type Horario, momento, type Trabajo } from '../domain/red.ts';

export type Ficha = OpResponse<'getParadasById'>;
export interface Fila {
  id: number;
  nombre: string;
  objetivo: string;
  contingencia: string;
  responsable_id: number | null;
  responsable: string | null;
  desde: string;
  hasta: string;
  hora: string;
  horas_dia: number;
  fines_de_semana: 0 | 1;
  estado: Ficha['estado'];
  acordada_con: string;
  acordada: string | null;
  acordada_por: string | null;
  real_desde: string | null;
  real_hasta: string | null;
  conclusion: string;
}
export type FilaTrabajo = Trabajo & {
  fase: Ficha['trabajos'][number]['fase'];
  nombre: string;
  orden_id: number | null;
  orden_estado: string | null;
  asignado_id: number | null;
  asignado: string | null;
  real_inicio: string | null;
  real_fin: string | null;
  hecho: string | null;
};
export type FilaDependencia = Dependencia & { obligatoria: 0 | 1 };

export async function buscarParada(c: Context<AppEnv>): Promise<Fila> {
  return (
    (await c.env.DB.prepare(
      `SELECT x.id, x.nombre, x.objetivo, x.contingencia, x.responsable_id, r.nombre AS responsable, x.desde, x.hasta,
         x.hora, x.horas_dia, x.fines_de_semana, x.estado, x.acordada_con, x.acordada, p.nombre AS acordada_por,
         x.real_desde, x.real_hasta, x.conclusion
       FROM paradas x LEFT JOIN usuarios r ON r.id = x.responsable_id LEFT JOIN usuarios p ON p.id = x.acordada_por_id
       WHERE x.id = ? AND x.organizacion_id = ?`,
    )
      .bind(param(c), orgDe(c.get('user')))
      .first<Fila>()) ?? fail(404, 'Esa parada no existe')
  );
}

export const horarioDe = (p: Fila): Horario => ({
  ...{ desde: p.desde, hora: p.hora, horas_dia: p.horas_dia },
  fines_de_semana: p.fines_de_semana === 1,
});

/** Un trabajo con orden está hecho cuando lo está la orden. Uno sin ella, cuando alguien lo dice. */
export async function leerRed(db: D1Database, parada: number) {
  const [ts, ds] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT t.id, t.fase, t.nombre, t.orden_id, t.horas, t.optimista, t.pesimista, t.no_antes,
           o.estado AS orden_estado, o.asignado_id, u.nombre AS asignado, o.inicio AS real_inicio,
           CASE WHEN t.orden_id IS NULL THEN t.hecho WHEN o.estado IN ('terminada', 'cerrada') THEN o.fin END AS real_fin,
           t.hecho
         FROM parada_trabajos t LEFT JOIN ordenes o ON o.id = t.orden_id LEFT JOIN usuarios u ON u.id = o.asignado_id
         WHERE t.parada_id = ? ORDER BY t.id`,
      )
      .bind(parada),
    db
      .prepare(
        `SELECT d.antes_id, d.despues_id, d.tipo, d.desfase, d.obligatoria FROM parada_dependencias d
         JOIN parada_trabajos t ON t.id = d.despues_id WHERE t.parada_id = ? ORDER BY d.antes_id`,
      )
      .bind(parada),
  ]);
  return {
    trabajos: ts!.results as unknown as FilaTrabajo[],
    deps: ds!.results as unknown as FilaDependencia[],
  };
}

/** Cada trabajo con cuándo toca, según el camino crítico y el horario de la parada. */
export function programa(p: Fila, trabajos: FilaTrabajo[], deps: FilaDependencia[]) {
  const red = calcular(trabajos, deps) ?? fail(409, 'Hay trabajos que dependen de sí mismos');
  const h = horarioDe(p);
  return {
    ...{ horas: red.total, desviacion: red.desviacion, caben: horasQueCaben(h, p.hasta) },
    trabajos: trabajos.map((t) => {
      const x = red.por.get(t.id)!;
      const fin = momento(x.fin, h, x.fin > x.inicio);
      return { ...t, ...x, desde: momento(x.inicio, h, x.fin === x.inicio), hasta: fin };
    }),
  };
}

export async function leerFicha(c: Context<AppEnv>): Promise<Ficha> {
  const db = c.env.DB;
  const p = await buscarParada(c);
  const { trabajos, deps } = await leerRed(db, p.id);
  const plan = programa(p, trabajos, deps);
  const [as, bs, bt, cs] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT a.id, a.codigo, a.nombre FROM parada_activos x JOIN activos a ON a.id = x.activo_id
         WHERE x.parada_id = ? ORDER BY a.codigo`,
      )
      .bind(p.id),
    db
      .prepare(
        `SELECT b.id, b.motivo, b.creado, u.nombre AS creado_por FROM parada_bases b
         LEFT JOIN usuarios u ON u.id = b.creado_por_id WHERE b.parada_id = ? ORDER BY b.id`,
      )
      .bind(p.id),
    db
      .prepare(
        `SELECT t.base_id, t.trabajo_id, t.nombre, t.inicio, t.fin, t.horas FROM parada_base_trabajos t
         JOIN parada_bases b ON b.id = t.base_id WHERE b.parada_id = ? ORDER BY t.id`,
      )
      .bind(p.id),
    // Lo que hay abierto en esas máquinas y no está ya en una parada.
    db
      .prepare(
        `SELECT o.id, o.titulo, a.codigo AS activo_codigo, o.horas_estimadas FROM ordenes o
         JOIN activos a ON a.id = o.activo_id
         WHERE o.activo_id IN (SELECT activo_id FROM parada_activos WHERE parada_id = ?)
           AND o.estado IN ('pendiente', 'asignada', 'en_espera') AND ${filtroActivos(c.get('user'))}
           AND NOT EXISTS (SELECT 1 FROM parada_trabajos t JOIN paradas q ON q.id = t.parada_id
             WHERE t.orden_id = o.id AND q.estado IN ('propuesta', 'acordada'))
         ORDER BY o.prioridad, o.id LIMIT 200`,
      )
      .bind(p.id),
  ]);
  const deBase = bt!.results as unknown as (Ficha['bases'][number]['trabajos'][number] & { base_id: number })[];
  return {
    ...p,
    fines_de_semana: p.fines_de_semana === 1,
    activos: as!.results as unknown as Ficha['activos'],
    ...{ horas: plan.horas, caben: plan.caben, desviacion: plan.desviacion },
    trabajos: plan.trabajos.map((t) => ({
      ...{ id: t.id, fase: t.fase, nombre: t.nombre, orden_id: t.orden_id, orden_estado: t.orden_estado },
      ...{ asignado_id: t.asignado_id, asignado: t.asignado, horas: t.horas, no_antes: t.no_antes },
      ...{ optimista: t.optimista, pesimista: t.pesimista, inicio: t.inicio, fin: t.fin, desde: t.desde },
      ...{ hasta: t.hasta, holgura: t.holgura, holgura_libre: t.holgura_libre, critico: t.critico },
      ...{ real_inicio: t.real_inicio, real_fin: t.real_fin },
      antes: deps
        .filter((d) => d.despues_id === t.id)
        .map((d) => ({ id: d.antes_id, tipo: d.tipo, desfase: d.desfase, obligatoria: d.obligatoria === 1 })),
    })),
    bases: (bs!.results as unknown as Omit<Ficha['bases'][number], 'trabajos'>[]).map((b) => ({
      ...b,
      trabajos: deBase
        .filter((t) => t.base_id === b.id)
        .map(({ trabajo_id, nombre, inicio, fin, horas }) => ({ trabajo_id, nombre, inicio, fin, horas })),
    })),
    candidatas: cs!.results as unknown as Ficha['candidatas'],
  };
}
