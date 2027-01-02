import type { Context } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requireModulo, requirePermiso } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { SQL_COSTE_TOTAL, tarifaDe } from '../../costes/domain/coste.ts';
import { equipoTecnico } from '../../costes/infra/tarifas.ts';
import { costeCadaVez, type CosteCadaVez, hayQueMirar, separacion } from '../domain/coste-previsto.ts';
import { COLUMNAS, DESDE } from './columnas.ts';
import { capacidadPorMes, mesesDesde, type PlanPrevision, vecesPrevistas } from '../domain/prevision.ts';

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
  proveedor: string | null;
  coste_servicio: number | null;
  tipo_inspeccion: string | null;
  origen: string;
}
interface ConCoste extends Fila {
  cada_vez: CosteCadaVez;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const suma = (n: readonly number[]) => r2(n.reduce((s, x) => s + x, 0));
const hoyEs = () => new Date().toISOString().slice(0, 10);

function comprobarMeses(valor: unknown, porDefecto: number): number {
  const n = Number(valor ?? porDefecto);
  if (!Number.isInteger(n) || n < 1 || n > 12) fail(400, 'La previsión es de 1 a 12 meses');
  return n;
}

/** Los planes en uso que ve la persona con lo que cuesta cada vez, y las horas a la semana del equipo. */
async function leerPlanes(db: D1Database, u: SessionUser, columnas: string, desde: string) {
  const [{ results: filas }, equipo, { results: materiales }] = await Promise.all([
    db
      .prepare(
        `SELECT ${columnas}, p.coste_servicio, COALESCE(NULLIF(p.especialidad, ''), g.especialidad, '') AS especialidad,
           g.horas_estimadas AS horas FROM ${desde}
         WHERE p.activo = 1 AND a.estado != 'baja' AND ${filtroActivos(u)} ORDER BY a.codigo, p.titulo`,
      )
      .all<Fila>(),
    equipoTecnico(db, orgDe(u)),
    db
      .prepare(
        `SELECT gr.gama_id, gr.repuesto_id, gr.cantidad, r.precio FROM gama_repuestos gr
         JOIN repuestos r ON r.id = gr.repuesto_id`,
      )
      .all<{ gama_id: number; repuesto_id: number; cantidad: number; precio: number }>(),
  ]);
  const conTarifa = equipo.filter((x) => x.coste_hora > 0);
  const porGama = new Map<number, typeof materiales>();
  for (const m of materiales) porGama.set(m.gama_id, [...(porGama.get(m.gama_id) ?? []), m]);
  const planes = filas.map((f): ConCoste => ({
    ...f,
    horas_dia: f.horas_dia ?? 0,
    cada_vez: costeCadaVez({
      ...{ horas: f.horas, externo: f.proveedor_id !== null, coste_servicio: f.coste_servicio },
      ...{ tarifa: tarifaDe(conTarifa, f.especialidad), materiales: porGama.get(f.gama_id ?? 0) ?? [] },
    }),
  }));
  return { planes, porGama, horasSemana: equipo.reduce((s, x) => s + x.horas, 0) };
}

/** Las horas que pone el equipo cada vez: ninguna si lo hace un proveedor. */
const horasPropias = (p: Fila): number => (p.proveedor_id === null ? (p.horas ?? 0) : 0);

/** Cada plan con los días que tocará y lo que costará, sin los que no tocan. */
function repartir(planes: readonly ConCoste[], hoy: string, hasta: string, meses: readonly string[]) {
  const sin_uso: ConCoste[] = [];
  const tocan: { p: ConCoste; dias: string[]; veces: number[] }[] = [];
  for (const p of planes) {
    const dias = vecesPrevistas(p, hoy, hasta);
    if (!dias) sin_uso.push(p);
    else if (dias.length) tocan.push({ p, dias, veces: meses.map((m) => dias.filter((d) => d.startsWith(m)).length) });
  }
  return { tocan, sin_uso };
}

/** Lo que costarán los planes en uso en los próximos meses, y este año lo gastado, lo que está en marcha y lo que queda. */
export async function costePrevisto(c: Context<AppEnv>, columnas: string, desde: string) {
  requirePermiso(c, 'costes.ver');
  requireModulo(c, 'costes');
  const db = c.env.DB;
  const u = c.get('user');
  const hoy = hoyEs();
  const { meses, hasta } = mesesDesde(hoy, comprobarMeses(c.req.query('meses'), 12));
  const oficio = c.req.query('especialidad') ?? '';
  const maquina = Number(c.req.query('activo_id')) || 0;
  const anio = hoy.slice(0, 4);
  const leido = await leerPlanes(db, u, columnas, desde);
  const planes = leido.planes.filter(
    (p) => (!oficio || p.especialidad === oficio) && (!maquina || p.activo_id === maquina),
  );
  const { tocan, sin_uso } = repartir(planes, hoy, hasta, meses);
  const delAnio = repartir(planes, hoy, `${anio}-12-31`, []).tocan;
  const { results: ordenes } = await db
    .prepare(
      `SELECT o.estado, o.plan_id, o.presupuesto_externo,
         CASE WHEN o.estado IN ('terminada', 'cerrada') THEN ${SQL_COSTE_TOTAL} ELSE 0 END AS coste
       FROM ordenes o JOIN activos a ON a.id = o.activo_id JOIN planes p ON p.id = o.plan_id
       LEFT JOIN gamas g ON g.id = p.gama_id
       WHERE ${filtroActivos(u)} AND (o.estado IN ('pendiente', 'asignada', 'en_curso', 'en_espera')
           OR (o.estado IN ('terminada', 'cerrada') AND o.fin >= ?1))
         AND (?2 = '' OR COALESCE(NULLIF(p.especialidad, ''), g.especialidad, '') = ?2) AND (?3 = 0 OR o.activo_id = ?3)`,
    )
    .bind(`${anio}-01-01`, oficio, maquina)
    .all<{ estado: string; plan_id: number; presupuesto_externo: number | null; coste: number }>();
  const cadaVez = new Map(planes.map((p) => [p.id, p.cada_vez.total]));
  const enMarcha = ordenes.filter((o) => !['terminada', 'cerrada'].includes(o.estado));
  // La primera vez de un plan con una orden en marcha ya se cuenta en esa orden.
  const conOrden = new Set(enMarcha.map((o) => o.plan_id));
  const quedan = delAnio.map(({ p, dias }) => ({ p, veces: dias.length - (conOrden.has(p.id) ? 1 : 0) }));
  type Respuesta = OpResponse<'getPlanesCostes'>;
  return reply<'getPlanesCostes'>(c, {
    hoy,
    hasta,
    meses: meses.map((mes, i): Respuesta['meses'][number] => {
      const partida = (k: 'mano_obra' | 'materiales' | 'servicio' | 'total') =>
        suma(tocan.map((t) => t.veces[i]! * t.p.cada_vez[k]));
      return {
        ...{ mes, mano_obra: partida('mano_obra'), materiales: partida('materiales'), servicio: partida('servicio') },
        ...{
          total: partida('total'),
          sin_datos: suma(tocan.map((t) => (t.p.cada_vez.falta.length ? t.veces[i]! : 0))),
        },
      };
    }),
    planes: tocan.map(({ p, dias }) => ({
      ...{ id: p.id, titulo: p.titulo, activo_id: p.activo_id, activo_codigo: p.activo_codigo },
      ...{ especialidad: p.especialidad, proveedor: p.proveedor, horas: horasPropias(p), veces: dias.length },
      ...{ cada_vez: p.cada_vez, total: r2(dias.length * p.cada_vez.total) },
      ...{ frecuencia_tipo: p.frecuencia_tipo, frecuencia_valor: p.frecuencia_valor },
    })),
    sin_uso: sin_uso.map(({ id, titulo, activo_codigo }) => ({ id, titulo, activo_codigo })),
    anio: {
      anio: Number(anio),
      real: suma(ordenes.map((o) => o.coste)),
      en_marcha: suma(enMarcha.map((o) => o.presupuesto_externo || (cadaVez.get(o.plan_id) ?? 0))),
      previsto: suma(quedan.map((x) => x.veces * x.p.cada_vez.total)),
      sin_datos: suma(quedan.map((x) => (x.p.cada_vez.falta.length ? x.veces : 0))),
    },
  });
}

/** Qué pasaría con otras frecuencias u otras horas del equipo. No guarda nada ni toca los planes. */
export async function probarPlanes(c: Context<AppEnv>, columnas: string, desde: string) {
  requirePermiso(c, 'costes.ver');
  requireModulo(c, 'costes');
  const b = await readOpBody<'postPlanesProbar'>(c);
  const hoy = hoyEs();
  const { meses, hasta } = mesesDesde(hoy, comprobarMeses(b.meses, 12));
  const cambios = new Map((b.cambios ?? []).map((x) => [x.plan_id, x]));
  if (cambios.size > 200) fail(400, 'Como mucho, 200 planes de una vez');
  for (const x of cambios.values())
    if (!(Number.isFinite(x.frecuencia_valor) && x.frecuencia_valor >= 1 && x.frecuencia_valor <= 100_000))
      fail(400, 'Cada cuánto tiene que ser 1 o más');
  const otras = b.horas_semana ?? null;
  if (otras !== null && !(otras >= 0 && otras <= 10_000)) fail(400, 'Las horas del equipo no valen');
  const { planes, horasSemana } = await leerPlanes(c.env.DB, c.get('user'), columnas, desde);
  for (const id of cambios.keys()) if (!planes.some((p) => p.id === id)) fail(404, 'Ese plan no existe o está parado');
  const con = planes.map((p): ConCoste => {
    const x = cambios.get(p.id);
    return x ? { ...p, frecuencia_tipo: x.frecuencia_tipo, frecuencia_valor: x.frecuencia_valor } : p;
  });
  const [antes, despues] = [planes, con].map((lista) => repartir(lista, hoy, hasta, meses).tocan) as [
    ReturnType<typeof repartir>['tocan'],
    ReturnType<typeof repartir>['tocan'],
  ];
  const [cap, capOtra] = [horasSemana, otras ?? horasSemana].map((h) => capacidadPorMes(meses, hoy, h));
  const mes = (t: typeof antes, i: number, capacidad: number) => ({
    horas: suma(t.map((x) => x.veces[i]! * horasPropias(x.p))),
    coste: suma(t.map((x) => x.veces[i]! * x.p.cada_vez.total)),
    capacidad,
  });
  const uno = (t: typeof antes, id: number) => {
    const x = t.find((y) => y.p.id === id);
    const veces = x?.dias.length ?? 0;
    return { veces, coste: r2(veces * (x?.p.cada_vez.total ?? 0)) };
  };
  return reply<'postPlanesProbar'>(c, {
    horas_semana: horasSemana,
    meses: meses.map((m, i) => ({ mes: m, antes: mes(antes, i, cap![i]!), despues: mes(despues, i, capOtra![i]!) })),
    planes: planes
      .filter((p) => cambios.has(p.id))
      .map((p) => {
        const [a, d] = [uno(antes, p.id), uno(despues, p.id)];
        return {
          ...{ id: p.id, titulo: p.titulo, activo_codigo: p.activo_codigo, falta: p.cada_vez.falta },
          // Hacerlo menos de lo que pide la ley, una norma o un contrato no es solo cuestión de dinero.
          ...{
            antes: a,
            despues: d,
            obligado: p.tipo_inspeccion !== null || ['norma', 'contrato'].includes(p.origen),
          },
        };
      }),
  });
}

/** Lo que se tarda y se gasta de verdad en cada plan en los últimos doce meses, frente a lo que dice ahora su gama. */
export async function desviacionesPlanes(c: Context<AppEnv>, columnas: string, desde: string) {
  requirePermiso(c, 'costes.ver');
  requireModulo(c, 'costes');
  const db = c.env.DB;
  const u = c.get('user');
  const HECHAS = `ordenes o JOIN activos a ON a.id = o.activo_id WHERE o.plan_id IS NOT NULL
    AND o.estado IN ('terminada', 'cerrada') AND o.fin >= date('now', '-12 months') AND ${filtroActivos(u)}`;
  const [{ planes, porGama }, { results: hechas }, { results: gastado }] = await Promise.all([
    leerPlanes(db, u, columnas, desde),
    db
      .prepare(
        `SELECT plan_id, COUNT(*) AS veces, AVG(NULLIF(horas, 0)) AS horas, AVG(coste) AS coste FROM (
           SELECT o.plan_id, COALESCE((SELECT SUM(x.horas) FROM orden_partes x WHERE x.orden_id = o.id), o.horas_trabajo) AS horas,
             ${SQL_COSTE_TOTAL} AS coste FROM ${HECHAS}) GROUP BY plan_id`,
      )
      .all<{ plan_id: number; veces: number; horas: number | null; coste: number }>(),
    db
      .prepare(
        `SELECT o.plan_id, r.id, r.codigo, r.descripcion, r.unidad, SUM(-m.cantidad) AS cantidad
         FROM movimientos m JOIN repuestos r ON r.id = m.repuesto_id JOIN ordenes o ON o.id = m.orden_id
         WHERE m.orden_id IN (SELECT o.id FROM ${HECHAS}) GROUP BY o.plan_id, r.id`,
      )
      .all<{ plan_id: number; id: number; codigo: string; descripcion: string; unidad: string; cantidad: number }>(),
  ]);
  const { results: nombres } = await db
    .prepare(
      `SELECT r.id, r.codigo, r.descripcion, r.unidad FROM repuestos r
       WHERE r.id IN (SELECT gr.repuesto_id FROM gama_repuestos gr)`,
    )
    .all<{ id: number; codigo: string; descripcion: string; unidad: string }>();
  const filas = planes.flatMap((p) => {
    const h = hechas.find((x) => x.plan_id === p.id);
    if (!h) return [];
    const dice = new Map((porGama.get(p.gama_id ?? 0) ?? []).map((m) => [m.repuesto_id, m.cantidad]));
    const suyos = gastado.filter((g) => g.plan_id === p.id);
    const materiales = [
      ...suyos,
      ...nombres.filter((n) => dice.has(n.id) && !suyos.some((g) => g.id === n.id)).map((n) => ({ ...n, cantidad: 0 })),
    ]
      .map(({ id, codigo, descripcion, unidad, cantidad }) => ({
        ...{ id, codigo, descripcion, unidad, previsto: dice.get(id) ?? 0, real: r2(cantidad / h.veces) },
      }))
      .filter((m) => m.previsto !== m.real)
      .sort((x, y) => x.codigo.localeCompare(y.codigo, 'es'));
    const horas = { previsto: p.proveedor_id === null ? p.horas : null, real: h.horas === null ? null : r2(h.horas) };
    const coste = { previsto: p.cada_vez.falta.length ? null : p.cada_vez.total, real: r2(h.coste) };
    const [sh, sc] = [separacion(horas.real, horas.previsto), separacion(coste.real, coste.previsto)];
    return [
      {
        ...{ id: p.id, titulo: p.titulo, activo_codigo: p.activo_codigo, gama_id: p.gama_id, veces: h.veces },
        ...{ horas: { ...horas, separacion: sh }, coste: { ...coste, separacion: sc }, materiales },
        mirar: hayQueMirar(
          h.veces,
          sh,
          sc,
          ...materiales.map((m) => (m.previsto ? separacion(m.real, m.previsto) : 100)),
        ),
      },
    ];
  });
  return reply<'getPlanesDesviaciones'>(
    c,
    filas.sort((x, y) => Number(y.mirar) - Number(x.mirar) || y.veces - x.veces),
  );
}

/** Lo que costarán los planes en uso cada año, a precios de hoy, y de cuáles no se sabe el precio o cuándo tocan. */
export async function preventivoPorAnios(db: D1Database, u: SessionUser, anios: readonly number[]) {
  const hoy = hoyEs();
  const { planes } = await leerPlanes(db, u, COLUMNAS, DESDE);
  const hasta = `${Math.max(...anios)}-12-31`;
  // Uno diario toca unas 1.460 veces en cuatro años.
  const con = planes.map((p) => ({ p, dias: vecesPrevistas(p, hoy, hasta, 1500) }));
  const corto = ({ id, titulo, activo_codigo }: ConCoste) => ({ id, titulo, activo_codigo });
  const veces = (dias: readonly string[] | null, anio: number) =>
    (dias ?? []).filter((d) => d.startsWith(`${anio}-`)).length;
  return {
    anios: anios.map((anio) => {
      const partida = (k: 'mano_obra' | 'materiales' | 'servicio') =>
        suma(con.map((x) => veces(x.dias, anio) * x.p.cada_vez[k]));
      return { anio, mano_obra: partida('mano_obra'), materiales: partida('materiales'), externo: partida('servicio') };
    }),
    sin_precio: con
      .filter((x) => x.p.cada_vez.falta.length && anios.some((a) => veces(x.dias, a)))
      .map((x) => corto(x.p)),
    sin_fecha: con.filter((x) => !x.dias).map((x) => corto(x.p)),
  };
}

/**
 * Lo que costará el preventivo que falta este año: lo que está en marcha y lo que tocará. Las órdenes con presupuesto de un
 * proveedor no se cuentan aquí, porque ya se cuentan como encargos.
 */
export async function preventivoHastaFin(db: D1Database, u: SessionUser, hoy: string) {
  const [{ planes }, { results: enMarcha }] = await Promise.all([
    leerPlanes(db, u, COLUMNAS, DESDE),
    db
      .prepare(
        `SELECT o.plan_id, o.ejecucion <> 'interna' AND COALESCE(o.presupuesto_externo, 0) > 0 AS encargo
         FROM ordenes o JOIN activos a ON a.id = o.activo_id
         WHERE o.plan_id IS NOT NULL AND o.estado IN ('pendiente', 'asignada', 'en_curso', 'en_espera')
           AND ${filtroActivos(u)}`,
      )
      .all<{ plan_id: number; encargo: number }>(),
  ]);
  const { tocan, sin_uso } = repartir(planes, hoy, `${hoy.slice(0, 4)}-12-31`, []);
  const conOrden = new Set(enMarcha.map((o) => o.plan_id));
  const cadaVez = new Map(planes.map((p) => [p.id, p.cada_vez.total]));
  const quedan = tocan
    .map(({ p, dias }) => ({ p, veces: dias.length - (conOrden.has(p.id) ? 1 : 0) }))
    .filter((x) => x.veces > 0);
  const corto = ({ id, titulo, activo_codigo }: ConCoste) => ({ id, titulo, activo_codigo });
  return {
    total: suma([
      ...enMarcha.map((o) => (o.encargo ? 0 : (cadaVez.get(o.plan_id) ?? 0))),
      ...quedan.map((x) => x.veces * x.p.cada_vez.total),
    ]),
    sin_precio: quedan.filter((x) => x.p.cada_vez.falta.length).map((x) => corto(x.p)),
    sin_fecha: sin_uso.map(corto),
  };
}
