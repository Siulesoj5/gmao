import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate, nowStamp, oneOf, optionalId, optionalNumber, param, text } from '../../../shared/http.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import type { SessionUser } from '../../../shared/user.ts';
import type { Modulo } from '../../organizaciones/domain/herencia.ts';
import { CATALOGO, cumple, type Definicion, limitesDe } from '../domain/catalogo.ts';
import { datos } from './datos.ts';
import { iguales } from './iguales.ts';
import { definicionesPropias, propios, vePropio } from './propios.ts';
import { cerrarMes } from './cierres.ts';
import { indicadores as calcular } from '../domain/kpi.ts';
import { pareto } from '../domain/pareto.ts';
import * as medidas from './medir.ts';
import { SQL_COSTE_TOTAL } from '../../costes/domain/coste.ts';

/** Gráficas e indicadores de mantenimiento. Se monta en /api/indicadores. */
export const indicadores = new Hono<AppEnv>();
indicadores.use('*', conPermiso('indicadores.ver'));
indicadores.route('/datos', datos);
indicadores.route('/propios', propios);
indicadores.route('/iguales', iguales);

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
  const ubicacionId = Number(c.req.query('ubicacion_id')) || null;
  return { desde, hasta, activoId, ubicacionId };
}

// Fallos del periodo: correctivas terminadas o cerradas, por la fecha en que se terminaron.
// Terminar en otra orden lo que quedó de una avería no es otra avería.
const FALLOS = `o.tipo = 'correctiva' AND o.sigue_a IS NULL AND o.parte_de IS NULL AND o.estado IN ('terminada', 'cerrada') AND substr(o.fin, 1, 10) BETWEEN ? AND ?`;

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
  return reply<'getIndicadoresPareto'>(c, {
    desde: p.desde,
    hasta: p.hasta,
    activoId: p.activoId,
    dimension,
    medida,
    barras: pareto(results),
  });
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
        `SELECT COUNT(*) AS n, COUNT(o.horas_parada) AS con, COALESCE(SUM(o.horas_parada), 0) AS parada FROM ordenes o WHERE ${FALLOS}
           AND o.${visibles} AND (? IS NULL OR o.activo_id = ?)`,
      )
      .bind(p.desde, p.hasta, p.activoId, p.activoId)
      .first<{ n: number; con: number; parada: number }>(),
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
    fallosConParada: fallos?.con ?? 0,
    horasParadaFallos: fallos?.parada ?? 0,
    horasTrabajoPreventivo: trabajo?.prev ?? 0,
    horasTrabajoTotal: trabajo?.total ?? 0,
  };
  return reply<'getIndicadoresResumen'>(c, {
    ...{ desde: p.desde, hasta: p.hasta, activoId: p.activoId },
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
      fallosConParada: 0,
      horasParadaFallos: m.parada,
      horasTrabajoPreventivo: 0,
      horasTrabajoTotal: 0,
    });
    return { activo_id: Number(id), horas_funcionamiento: m.uso, horas_parada: m.parada, disponibilidad };
  });
  return reply<'getIndicadoresDisponibilidad'>(c, { desde, hasta, maquinas });
});

type Ubicacion = { id: number; padre_id: number | null; nombre: string };
/** Lo que se mira: toda la organización, una máquina o un sitio con todo lo que hay dentro. */
async function ambitoDe(c: Context<AppEnv>, activo: number | null, ubicacion: number | null) {
  const u = c.get('user');
  const db = c.env.DB;
  const maquinas = filtroActivos(u);
  const todo = { activo, maquinas, parte: false, cadena: [] as medidas.Dueno[] };
  if (activo === null && ubicacion === null) return todo;
  const [a, { results }] = await Promise.all([
    activo === null
      ? null
      : db
          .prepare(`SELECT a.codigo, a.ubicacion_id FROM activos a WHERE a.id = ? AND ${maquinas}`)
          .bind(activo)
          .first<{ codigo: string; ubicacion_id: number | null }>(),
    db
      .prepare('SELECT id, padre_id, nombre FROM ubicaciones WHERE organizacion_id = ? LIMIT 5000')
      .bind(orgDe(u))
      .all<Ubicacion>(),
  ]);
  const de = new Map(results.map((x) => [x.id, x]));
  const arriba = (id: number | null): medidas.Dueno[] => {
    const r: medidas.Dueno[] = [];
    for (let x = de.get(id ?? 0); x && !r.some((y) => y.id === x!.id); x = de.get(x.padre_id ?? 0))
      r.push({ tipo: 'ubicacion', id: x.id, nombre: x.nombre });
    return r;
  };
  if (activo !== null) {
    if (!a) fail(404, 'Esa máquina no existe');
    return { ...todo, cadena: [{ tipo: 'activo' as const, id: activo, nombre: a.codigo }, ...arriba(a.ubicacion_id)] };
  }
  if (!de.has(ubicacion!)) fail(404, 'Ese sitio no existe');
  const dentro = results.filter((x) => arriba(x.id).some((y) => y.id === ubicacion)).map((x) => x.id);
  return {
    ...{ activo: null, parte: true, cadena: arriba(ubicacion) },
    maquinas: `${maquinas} AND a.ubicacion_id IN (${dentro.join(', ')})`,
  };
}

/** Los que puede ver una persona, por su permiso y por lo que tiene contratado su organización. */
export const visibles = (u: SessionUser): Definicion[] =>
  CATALOGO.filter((d) => tiene(u, d.permiso) && (d.modulo === null || u.modulos[d.modulo as Modulo]));

/** Los del programa y los propios de su organización que puede ver. */
async function todosLosVisibles(db: D1Database, u: SessionUser, retirados = false): Promise<Definicion[]> {
  return [...visibles(u), ...(await definicionesPropias(db, orgDe(u), retirados)).filter((d) => vePropio(u, d))];
}

/** Todos los indicadores del periodo, con de qué cifras salen, lo que valían en el anterior y su objetivo. */
indicadores.get('/catalogo', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const p = periodo(c);
  const dias = Math.round((Date.parse(p.hasta) - Date.parse(p.desde)) / 86_400_000);
  const antes = sumarDias(p.desde, -1);
  const [{ cadena, ...lugar }, definiciones] = await Promise.all([
    ambitoDe(c, p.activoId, p.ubicacionId),
    todosLosVisibles(db, u),
  ]);
  const ambito = { ...lugar, organizacion: orgDe(u), definiciones };
  const [ahora, previo, objetivos, favoritos, alertas] = await Promise.all([
    medidas.medir(db, { ...ambito, desde: p.desde, hasta: p.hasta }),
    medidas.medir(db, { ...ambito, desde: sumarDias(antes, -dias), hasta: antes }),
    medidas.objetivosDe(db, orgDe(u), p.hasta, cadena),
    db
      .prepare('SELECT indicador FROM indicador_favoritos WHERE usuario_id = ? AND organizacion_id = ?')
      .bind(u.id, orgDe(u))
      .all<{ indicador: string }>()
      .then((r) => new Set(r.results.map((x) => x.indicador))),
    // Las alertas son de toda la organización: no salen al mirar una parte ni a quien solo ve algunas máquinas.
    cadena.length || u.activos
      ? []
      : db
          .prepare(
            `SELECT x.id, x.indicador, x.desde_mes, x.meses, x.reconocida, x.nota, q.nombre AS usuario
             FROM indicador_alertas x LEFT JOIN usuarios q ON q.id = x.reconocida_por_id
             WHERE x.organizacion_id = ? AND x.hasta_mes IS NULL AND x.avisada IS NOT NULL`,
          )
          .bind(orgDe(u))
          .all<NonNullable<OpResponse<'getIndicadoresCatalogo'>['lista'][number]['alerta']> & { indicador: string }>()
          .then((r) => r.results),
  ]);
  return reply<'getIndicadoresCatalogo'>(c, {
    ...{ desde: p.desde, hasta: p.hasta, puede_cambiar: tiene(u, 'ordenes.planificar') },
    lista: ambito.definiciones.flatMap((d) => {
      const r = ahora.get(d.codigo);
      if (!r) return [];
      // El objetivo de un recuento es el de ese sitio entero: no vale para una parte.
      const suyo = objetivos.get(d.codigo);
      const objetivo = suyo && (d.cuenta === 'periodo' || suyo.de === null) ? suyo : null;
      const al = alertas.find((x) => x.indicador === d.codigo);
      return [
        {
          ...{ codigo: d.codigo, version: d.version, nombre: d.nombre, familia: d.familia, unidad: d.unidad },
          ...{ sentido: d.sentido, cuenta: d.cuenta, formula: d.formula, fuera: d.fuera, sin_datos: d.sin_datos },
          ...{
            nivel: d.nivel,
            norma: d.norma,
            decimales: d.decimales,
            con_objetivo: d.con_objetivo,
            por_maquina: d.por_maquina,
          },
          ...{ responsable: d.propia?.responsable ?? null, favorito: favoritos.has(d.codigo) },
          ...r,
          anterior: previo.get(d.codigo)?.valor ?? null,
          objetivo,
          cumple: cumple(d.sentido, r.valor, objetivo),
          alerta: al
            ? {
                ...{ id: al.id, desde_mes: al.desde_mes, meses: al.meses, reconocida: al.reconocida },
                ...{ nota: al.nota, usuario: al.usuario },
              }
            : null,
        },
      ];
    }),
  });
});

/** Mis favoritos: solo cambian en qué orden los veo yo. */
indicadores.put('/:codigo/favorito', async (c) => {
  const u = c.get('user');
  const b = await readOpBody<'putIndicadoresByCodigoFavorito'>(c);
  if (typeof b.favorito !== 'boolean') fail(400, 'Di si es favorito o no');
  const codigo = c.req.param('codigo');
  if (!(await todosLosVisibles(c.env.DB, u)).some((d) => d.codigo === codigo)) fail(404, 'Ese indicador no existe');
  await c.env.DB.prepare(
    b.favorito
      ? 'INSERT OR IGNORE INTO indicador_favoritos (usuario_id, organizacion_id, indicador) VALUES (?, ?, ?)'
      : 'DELETE FROM indicador_favoritos WHERE usuario_id = ? AND organizacion_id = ? AND indicador = ?',
  )
    .bind(u.id, orgDe(u), codigo)
    .run();
  return reply<'putIndicadoresByCodigoFavorito'>(c, { ok: true });
});

/** Los objetivos que valen un día (por defecto, hoy). */
indicadores.get('/objetivos', async (c) => {
  const dia = c.req.query('dia')
    ? (isoDate(c.req.query('dia')) ?? fail(400, 'Día no válido'))
    : nowStamp().slice(0, 10);
  const u = c.get('user');
  const ve = new Set((await todosLosVisibles(c.env.DB, u)).map((d) => d.codigo));
  const o = await medidas.objetivosDe(c.env.DB, orgDe(u), dia);
  return reply<'getIndicadoresObjetivos'>(
    c,
    [...o.values()].filter((x) => ve.has(x.indicador)),
  );
});

/** Poner, cambiar o quitar un objetivo desde un día. Los de antes siguen valiendo para lo de antes. */
indicadores.put('/objetivos', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const u = c.get('user');
  const b = await readOpBody<'putIndicadoresObjetivos'>(c);
  const d =
    (await todosLosVisibles(c.env.DB, u)).find((x) => x.codigo === b.indicador) ?? fail(400, 'Ese indicador no existe');
  if (!d.con_objetivo) fail(400, 'A ese indicador no se le puede poner un objetivo');
  const activo = optionalId(b.activo_id, 'Máquina');
  const ubicacion = optionalId(b.ubicacion_id, 'Sitio');
  if (activo !== null && ubicacion !== null) fail(400, 'Elige una máquina o un sitio, no los dos');
  const { cadena } = await ambitoDe(c, activo, ubicacion);
  if (!cadena.length && u.activos) fail(403, 'Solo puedes poner objetivos a las máquinas que ves');
  if (ubicacion !== null && u.activos) fail(403, 'Solo puedes poner objetivos a las máquinas que ves');
  if (cadena.length && !d.por_maquina) fail(400, 'Ese indicador es de toda la organización');
  const tope = d.unidad === '%' ? 100 : 1e9;
  const meta = optionalNumber(b.meta, 'Objetivo', 0, tope);
  const limite = meta === null ? null : optionalNumber(b.limite, 'Límite', 0, tope);
  const hasta = meta === null ? null : optionalNumber(b.hasta, 'Hasta', 0, tope);
  if (meta !== null && hasta !== null && hasta <= meta)
    fail(400, 'El segundo valor tiene que ser mayor que el primero');
  if (meta !== null && hasta === null && d.sentido === 'sin')
    fail(400, 'Ese indicador no mejora ni al subir ni al bajar: su objetivo es estar entre dos valores');
  if (hasta === null && meta !== null && limite !== null && (d.sentido === 'sube' ? limite >= meta : limite <= meta))
    fail(400, d.sentido === 'sube' ? 'El límite va por debajo del objetivo' : 'El límite va por encima del objetivo');
  const desde = isoDate(b.desde) ?? fail(400, 'Falta desde cuándo vale');
  const motivo = text(b.motivo, 'el motivo', 300);
  // Solo se avisa de los de toda la organización, que son los que se guardan al cerrar el mes.
  const meses = cadena.length ? 1 : Math.trunc(optionalNumber(b.meses, 'Meses', 1, 12) ?? 1);
  await c.env.DB.prepare(
    `INSERT INTO indicador_objetivos
       (organizacion_id, indicador, meta, limite, hasta, desde, motivo, usuario_id, activo_id, ubicacion_id, meses)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(orgDe(u), d.codigo, meta, limite, hasta, desde, motivo, u.id, activo, ubicacion, meses)
    .run();
  await auditar(c, {
    ...{ accion: 'indicadores.objetivo', modulo: 'indicadores', objeto: `indicador:${d.codigo}`, motivo },
    detalle: `${cadena[0] ? `${cadena[0].nombre}: ` : ''}${meta === null ? 'sin objetivo' : `${hasta === null ? meta : `entre ${meta} y ${hasta}`} ${d.unidad}`} desde ${desde}`,
  }).run();
  return reply<'putIndicadoresObjetivos'>(c, { ok: true });
});

/** Alguien dice que lo está mirando. La alerta sigue abierta hasta que el indicador vuelve a su objetivo. */
indicadores.put('/alertas/:id', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const u = c.get('user');
  const id = param(c);
  const { nota } = await readOpBody<'putIndicadoresAlertasById'>(c);
  const x = await c.env.DB.prepare(
    `SELECT indicador FROM indicador_alertas
     WHERE id = ? AND organizacion_id = ? AND hasta_mes IS NULL AND avisada IS NOT NULL`,
  )
    .bind(id, orgDe(u))
    .first<{ indicador: string }>();
  const d = x && !u.activos && (await todosLosVisibles(c.env.DB, u)).find((v) => v.codigo === x.indicador);
  if (!d) fail(404, 'Esa alerta ya no está abierta');
  const motivo = text(nota, 'qué se va a hacer', 300);
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE indicador_alertas SET reconocida = ?, reconocida_por_id = ?, nota = ? WHERE id = ?').bind(
      ...[nowStamp(), u.id, motivo, id],
    ),
    auditar(c, { accion: 'indicadores.alerta', modulo: 'indicadores', objeto: `indicador:${d.codigo}`, motivo }),
  ]);
  return reply<'putIndicadoresAlertasById'>(c, { ok: true });
});

type LineaDetalle = OpResponse<'getIndicadoresByCodigoDetalle'>[number];
const ORDEN_DE = `FROM ordenes o JOIN activos a ON a.id = o.activo_id`;
const orden = (dato: string, donde: string, desde = ORDEN_DE, orden = 'o.fin DESC') =>
  `SELECT a.codigo || ' · ' || o.titulo AS texto, ${dato} AS dato, substr(COALESCE(o.fin, o.creada), 1, 10) AS fecha,
     '/ordenes/' || o.id AS enlace ${desde} WHERE ${donde} AND @maquinas ORDER BY ${orden}, o.id DESC LIMIT 200`;
const horas = (sql: string) => `replace(printf('%g', ${sql}), '.', ',') || ' h'`;
const HORAS_PARADA = `CASE WHEN o.horas_parada IS NULL THEN 'Sin horas de parada' ELSE ${horas('o.horas_parada')} END`;
const SI_NO = (sql: string) => `CASE WHEN ${sql} THEN 'A tiempo' ELSE 'No' END`;
const AVERIAS = orden(HORAS_PARADA, medidas.FALLOS, ORDEN_DE, 'o.horas_parada DESC');
const ESPERANDO = orden(
  `CASE WHEN o.horas_estimadas IS NULL THEN 'Sin horas previstas' ELSE ${horas('o.horas_estimadas')} END`,
  `?1 = ?1 AND ${medidas.SIN_TERMINAR}`,
  ORDEN_DE,
  'o.creada',
);
/** De qué órdenes sale cada indicador. Los que no están aquí no tienen lista propia. */
const DETALLE: Record<string, string> = {
  ...{ mtbf: AVERIAS, mttr: AVERIAS, parada_mediana: AVERIAS, tasa_fallos: AVERIAS, disponibilidad: AVERIAS },
  ...{ pendientes: ESPERANDO, carga_pendiente: ESPERANDO },
  plazo_averias: orden(
    SI_NO(medidas.RESUELTA_A_TIEMPO),
    `${medidas.PLAZOS} AND o.tipo = 'correctiva'`,
    `FROM orden_plazos h JOIN ordenes o ON o.id = h.orden_id JOIN activos a ON a.id = o.activo_id`,
  ),
  cumplimiento: orden(SI_NO(medidas.HECHA_A_TIEMPO), medidas.TOCABAN),
};

indicadores.get('/:codigo/detalle', async (c) => {
  const u = c.get('user');
  const p = periodo(c);
  const d = visibles(u).find((x) => x.codigo === c.req.param('codigo')) ?? fail(404, 'Ese indicador no existe');
  if (!tiene(u, 'ordenes.ver_todas')) fail(403, 'No tienes permiso para ver las órdenes');
  const sql = DETALLE[d.codigo] ?? fail(404, 'Ese indicador no tiene lista');
  const { maquinas } = await ambitoDe(c, p.activoId, p.ubicacionId);
  const { results } = await c.env.DB.prepare(
    sql.replace('@maquinas', () => `${maquinas} AND (?3 IS NULL OR a.id = ?3)`),
  )
    .bind(p.desde, p.hasta, p.activoId)
    .all<LineaDetalle>();
  return reply<'getIndicadoresByCodigoDetalle'>(c, results);
});

const elMes = (v: unknown): string =>
  typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : fail(400, 'Mes no válido');
/** Los meses cerrados son de toda la organización: no los ve quien solo ve algunas máquinas. */
const deTodo = (u: SessionUser) => {
  if (u.activos) fail(403, 'Los meses cerrados son de todas las máquinas, y tú solo ves algunas');
};

/** Un mes cerrado: lo que valía entonces y lo que sale hoy con los datos de ese mes. */
indicadores.get('/cierres', async (c) => {
  const u = c.get('user');
  deTodo(u);
  const db = c.env.DB;
  const org = orgDe(u);
  const { results: meses } = await db
    .prepare(
      `SELECT x.mes, x.revision, x.motivo, MIN(x.creado) AS creado, q.nombre AS usuario FROM indicador_cierres x
       LEFT JOIN usuarios q ON q.id = x.usuario_id
       WHERE x.organizacion_id = ? GROUP BY x.mes, x.revision ORDER BY x.mes DESC, x.revision DESC LIMIT 200`,
    )
    .bind(org)
    .all<OpResponse<'getIndicadoresCierres'>['meses'][number]>();
  const mes = c.req.query('mes') ? elMes(c.req.query('mes')) : (meses[0]?.mes ?? null);
  const revisiones = meses.filter((m) => m.mes === mes).map((m) => m.revision);
  const revision = Number(c.req.query('revision')) || revisiones[0];
  if (mes === null || revision === undefined || !revisiones.includes(revision))
    return reply<'getIndicadoresCierres'>(c, { mes, revision: null, meses, lista: [], puede_cambiar: puedeCerrar(u) });
  // También los retirados: lo que valieron sigue en los meses de entonces.
  const definiciones = await todosLosVisibles(db, u, true);
  const [{ results }, ahora] = await Promise.all([
    db
      .prepare(
        `SELECT indicador, version, valor, estado, componentes, meta, meta_hasta FROM indicador_cierres
         WHERE organizacion_id = ? AND mes = ? AND revision = ? ORDER BY id`,
      )
      .bind(org, mes, revision)
      .all<{
        indicador: string;
        version: number;
        valor: number | null;
        estado: 'valido' | 'parcial' | 'no_evaluable';
        componentes: string;
        meta: number | null;
        meta_hasta: number | null;
      }>(),
    medidas.medir(db, {
      ...{ ...limitesDe(mes), activo: null, organizacion: org, definiciones },
      maquinas: `a.organizacion_id = ${org}`,
    }),
  ]);
  return reply<'getIndicadoresCierres'>(c, {
    ...{ mes, revision, meses, puede_cambiar: puedeCerrar(u) },
    lista: results.flatMap(({ componentes, ...x }) => {
      const d = definiciones.find((y) => y.codigo === x.indicador);
      const r = ahora.get(x.indicador);
      if (!d || !r) return [];
      return [
        {
          ...x,
          ...{ nombre: d.nombre, familia: d.familia, unidad: d.unidad, decimales: d.decimales, hoy: r.valor },
          cumple: cumple(
            d.sentido,
            x.valor,
            x.meta === null ? null : { meta: x.meta, hasta: x.meta_hasta, limite: null },
          ),
          otra_formula: d.version !== x.version,
          componentes: JSON.parse(componentes) as { nombre: string; valor: number }[],
        },
      ];
    }),
  });
});

const puedeCerrar = (u: SessionUser) => tiene(u, 'ordenes.planificar') && !u.activos;

/** Volver a calcular un mes cerrado. Lo de antes se queda como estaba. */
indicadores.post('/cierres', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const u = c.get('user');
  deTodo(u);
  const b = await readOpBody<'postIndicadoresCierres'>(c);
  const mes = elMes(b.mes);
  if (limitesDe(mes).hasta >= nowStamp().slice(0, 10)) fail(400, 'Ese mes todavía no ha terminado');
  const motivo = text(b.motivo, 'el motivo', 300);
  const org = orgDe(u);
  const ultima = await c.env.DB.prepare(
    'SELECT MAX(revision) AS n FROM indicador_cierres WHERE organizacion_id = ? AND mes = ?',
  )
    .bind(org, mes)
    .first<{ n: number | null }>();
  const revision = (ultima?.n ?? 0) + 1;
  await cerrarMes(c.env.DB, org, mes, revision, { usuario: u.id, motivo });
  await auditar(c, {
    ...{ accion: 'indicadores.cierre', modulo: 'indicadores', objeto: `mes:${mes}`, motivo },
    detalle: `Revisión ${revision}`,
  }).run();
  return reply<'postIndicadoresCierres'>(c, { revision }, 201);
});
