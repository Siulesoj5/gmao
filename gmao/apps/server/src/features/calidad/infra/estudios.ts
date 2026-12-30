import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  isoDate,
  nowStamp,
  oneOf,
  optionalId,
  optionalInteger,
  optionalNumber,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { SessionUser } from '../../../shared/user.ts';
import type { Caracteristica } from '../domain/control.ts';
import {
  calcularBase,
  capacidad,
  type Carta,
  cartas,
  type Dato,
  esDeMedidas,
  type Grafico,
  GRAFICOS,
  llevaTamano,
  REGLAS_SENAL,
  type ReglaSenal,
} from '../domain/proceso.ts';

/** Estudios de proceso: gráficos de control, señales y capacidad. En /api/estudios. */
export const estudios = new Hono<AppEnv>();
estudios.use('*', async (c, next) => {
  requirePermiso(c, 'ordenes.ver_todas');
  await next();
});

const MAX_PUNTOS = 2000;
const MAX_FILAS = 500;

type Fila = OpResponse<'getEstudios'>[number];
type Ficha = OpResponse<'getEstudiosById'>;
interface Estudio extends Omit<Fila, 'de_maquina' | 'archivado'> {
  de_maquina: number;
  archivado: number;
  tamano: number;
  por_que: string;
  condiciones: string;
  unidad: string;
  min: number | null;
  max: number | null;
  objetivo: number | null;
  reglas: string;
  conclusion: string;
  concluido_por: string | null;
  concluido: string | null;
}

/** Quien solo ve algunas máquinas ve los estudios de esas máquinas, no los generales. */
const visible = (u: SessionUser) => `e.organizacion_id = ?1${u.activos ? ` AND ${filtroActivos(u)}` : ''}`;
const ESTUDIOS = `SELECT e.id, e.nombre, e.activo_id, a.codigo AS activo, e.plan_id, p.nombre AS plan, e.caracteristica,
    e.grafico, e.de_maquina, e.archivado, e.tamano, e.por_que, e.condiciones, e.unidad, e.min, e.max, e.objetivo, e.reglas,
    e.conclusion, q.nombre AS concluido_por, e.concluido, e.creado,
    (SELECT COUNT(*) FROM estudio_puntos d WHERE d.estudio_id = e.id) AS puntos,
    (SELECT MAX(d.fecha) FROM estudio_puntos d WHERE d.estudio_id = e.id) AS ultimo
  FROM estudios_proceso e LEFT JOIN activos a ON a.id = e.activo_id LEFT JOIN control_planes p ON p.id = e.plan_id
  LEFT JOIN usuarios q ON q.id = e.concluido_por`;
const aFila = (e: Estudio): Fila => ({
  ...{ id: e.id, nombre: e.nombre, activo_id: e.activo_id, activo: e.activo, plan_id: e.plan_id, plan: e.plan },
  ...{ caracteristica: e.caracteristica, grafico: e.grafico, de_maquina: e.de_maquina === 1 },
  ...{ archivado: e.archivado === 1, puntos: e.puntos, ultimo: e.ultimo, creado: e.creado },
});

estudios.get('/', async (c) => {
  const u = c.get('user');
  const { results } = await c.env.DB.prepare(
    `${ESTUDIOS} WHERE ${visible(u)} ORDER BY e.archivado, e.nombre, e.id LIMIT 500`,
  )
    .bind(orgDe(u))
    .all<Estudio>();
  return reply<'getEstudios'>(c, results.map(aFila));
});

async function buscar(c: Context<AppEnv>): Promise<Estudio> {
  const u = c.get('user');
  return (
    (await c.env.DB.prepare(`${ESTUDIOS} WHERE ${visible(u)} AND e.id = ?2`)
      .bind(orgDe(u), param(c))
      .first<Estudio>()) ?? fail(404, 'Ese estudio no existe')
  );
}
/** Para cambiarlo: que se pueda planificar y que no esté archivado. */
async function paraCambiar(c: Context<AppEnv>): Promise<Estudio> {
  requirePermiso(c, 'ordenes.planificar');
  const e = await buscar(c);
  if (e.archivado) fail(409, 'El estudio está archivado: recupéralo para seguir');
  return e;
}

function camposCambiables(b: Partial<Record<string, unknown>>, medidas: boolean) {
  const numero = (v: unknown, que: string) => (medidas ? optionalNumber(v, que, -1e12, 1e12) : null);
  const [min, max] = [numero(b.min, 'El mínimo'), numero(b.max, 'El máximo')];
  if (min !== null && max !== null && min >= max) fail(400, 'El mínimo tiene que ser menor que el máximo');
  const reglas = b.reglas === undefined ? ['fuera', 'nueve', 'seis'] : Array.isArray(b.reglas) ? b.reglas : [];
  if (!reglas.length) fail(400, 'Elige al menos una señal');
  return {
    nombre: text(b.nombre, 'el nombre', 120),
    condiciones: optionalText(b.condiciones, 1000),
    ...{ min, max, objetivo: medidas ? optionalNumber(b.objetivo, 'El objetivo', 0.1, 10) : null },
    reglas: JSON.stringify([...new Set(reglas.map((r) => oneOf(r, REGLAS_SENAL, 'Señal')))]),
  };
}

function comprobarTamano(grafico: Grafico, n: number): void {
  if (grafico === 'x_r' && (n < 2 || n > 10)) fail(400, 'Con el recorrido, cada punto lleva de 2 a 10 medidas');
  if (grafico === 'x_s' && (n < 2 || n > 25)) fail(400, 'Con la desviación, cada punto lleva de 2 a 25 medidas');
  if (grafico === 'np' && n < 2) fail(400, 'Di de cuántas piezas es la muestra');
}

estudios.post('/', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postEstudios'>(c);
  const grafico = oneOf(b.grafico, GRAFICOS, 'Qué gráfico');
  const medidas = esDeMedidas(grafico);
  const propio = grafico === 'x_r' || grafico === 'x_s' || grafico === 'np';
  const tamano = propio ? (optionalInteger(b.tamano, 'Cuántas por punto', 1, 100_000) ?? 1) : 1;
  comprobarTamano(grafico, tamano);
  let activo = optionalId(b.activo_id, 'Máquina');
  let unidad = medidas ? optionalText(b.unidad, 20) : '';
  const caracteristica = text(b.caracteristica, 'qué se mide', 160);
  const plan = optionalId(b.plan_id, 'Plan de control');
  const cambiables = camposCambiables(b, medidas);
  if (plan) {
    if (grafico === 'c' || grafico === 'u') fail(400, 'En los controles no se cuentan defectos, sino piezas malas');
    const p =
      (await db
        .prepare(
          `SELECT x.activo_id, v.caracteristicas FROM control_planes x JOIN control_plan_versiones v ON v.plan_id = x.id
             AND v.estado = 'vigente' LEFT JOIN activos a ON a.id = x.activo_id
           WHERE x.id = ? AND x.organizacion_id = ?${u.activos ? ` AND ${filtroActivos(u)}` : ''}`,
        )
        .bind(plan, orgDe(u))
        .first<{ activo_id: number | null; caracteristicas: string }>()) ??
      fail(400, 'Ese plan de control no existe o no está en uso');
    const suya =
      (JSON.parse(p.caracteristicas) as Caracteristica[]).find((x) => x.nombre === caracteristica) ??
      fail(400, 'Ese plan de control no comprueba eso');
    if (medidas && suya.tipo !== 'numero') fail(400, 'Eso no se mide con un número: usa el gráfico de piezas malas');
    [activo, unidad] = [p.activo_id, medidas ? suya.unidad : ''];
  } else if (activo) {
    const a = await db
      .prepare(`SELECT 1 FROM activos a WHERE a.id = ? AND a.organizacion_id = ? AND ${filtroActivos(u)}`)
      .bind(activo, orgDe(u))
      .first();
    if (!a) fail(400, 'Esa máquina no existe');
  }
  if (u.activos && !activo) fail(400, 'Elige una de tus máquinas');
  const r = await db
    .prepare(
      `INSERT INTO estudios_proceso (organizacion_id, activo_id, plan_id, caracteristica, grafico, tamano, por_que,
         de_maquina, unidad, creado_por, nombre, condiciones, min, max, objetivo, reglas)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      ...[orgDe(u), activo, plan, caracteristica, grafico, tamano, optionalText(b.por_que, 500)],
      ...[medidas && b.de_maquina === true ? 1 : 0, unidad, u.id, ...Object.values(cambiables)],
    )
    .run();
  return reply<'postEstudios'>(c, { id: r.meta.last_row_id }, 201);
});

interface FilaPunto {
  numero: number;
  fecha: string;
  control_id: number | null;
  valores: string;
  tamano: number | null;
  apartado: number;
  motivo: string;
  apartado_por: string | null;
  nota: string;
  nota_por: string | null;
}
const leerPuntos = async (db: D1Database, id: number) =>
  (
    await db
      .prepare(
        `SELECT d.numero, d.fecha, d.control_id, d.valores, d.tamano, d.apartado, d.motivo, x.nombre AS apartado_por, d.nota,
           y.nombre AS nota_por
         FROM estudio_puntos d LEFT JOIN usuarios x ON x.id = d.apartado_por LEFT JOIN usuarios y ON y.id = d.nota_por
         WHERE d.estudio_id = ? ORDER BY d.numero`,
      )
      .bind(id)
      .all<FilaPunto>()
  ).results.map((d) => ({ ...d, valores: JSON.parse(d.valores) as number[], apartado: d.apartado === 1 }));
const aDatos = (puntos: Awaited<ReturnType<typeof leerPuntos>>, todos = false): Dato[] =>
  puntos.flatMap((p) =>
    p.valores.map((valor) => ({
      ...{ subgrupo: p.numero, valor, tamano: p.tamano, excluido: p.apartado && !todos },
    })),
  );
const aCarta = (x: Carta): NonNullable<Ficha['principal']> => ({
  centro: x.centro,
  puntos: x.puntos.map(({ subgrupo, excluido, ...p }) => ({ ...p, numero: subgrupo, apartado: excluido })),
});

estudios.get('/:id', async (c) => {
  const db = c.env.DB;
  const e = await buscar(c);
  const [puntos, limites] = await Promise.all([
    leerPuntos(db, e.id),
    db
      .prepare(
        `SELECT l.numero, l.centro, l.sigma, l.hasta, l.puntos, l.motivo, q.nombre AS aprobado_por, l.creado
         FROM estudio_limites l LEFT JOIN usuarios q ON q.id = l.aprobado_por WHERE l.estudio_id = ?
         ORDER BY l.numero DESC`,
      )
      .bind(e.id)
      .all<Ficha['limites'][number]>(),
  ]);
  const datos = aDatos(puntos, c.req.query('con_apartados') === '1');
  const reglas = JSON.parse(e.reglas) as ReglaSenal[];
  const base = limites.results[0] ?? calcularBase(datos, e.grafico, e.tamano);
  const dibujo = base ? cartas(datos, e.grafico, e.tamano, base, reglas) : null;
  const cabe = capacidad(datos, e.grafico, e.tamano, e, e.de_maquina === 1);
  const { normalidad, ...resto } = cabe ?? { normalidad: null };
  return reply<'getEstudiosById'>(c, {
    ...aFila(e),
    ...{ tamano: e.tamano, por_que: e.por_que, condiciones: e.condiciones, unidad: e.unidad },
    ...{ min: e.min, max: e.max, objetivo: e.objetivo, reglas, conclusion: e.conclusion },
    ...{ concluido_por: e.concluido_por, concluido: e.concluido, datos: puntos },
    ...(dibujo ? { principal: aCarta(dibujo.principal) } : {}),
    ...(dibujo?.variacion ? { variacion: aCarta(dibujo.variacion) } : {}),
    ...(cabe
      ? { capacidad: { ...(resto as Omit<typeof cabe, 'normalidad'>), ...(normalidad ? { normalidad } : {}) } }
      : {}),
    limites: limites.results,
    puede: tiene(c.get('user'), 'ordenes.planificar'),
  });
});

const anotar = (c: Context<AppEnv>, accion: string, e: Estudio, detalle: string, motivo?: string) =>
  auditar(c, {
    ...{ accion: `estudios.${accion}`, modulo: 'mejora' as const, objeto: `estudio:${e.id}` },
    detalle: `${e.nombre}: ${detalle}`,
    ...(motivo ? { motivo } : {}),
  });

estudios.put('/:id', async (c) => {
  const e = await paraCambiar(c);
  const v = camposCambiables(await readOpBody<'putEstudiosById'>(c), esDeMedidas(e.grafico));
  await c.env.DB.prepare(
    `UPDATE estudios_proceso SET nombre = ?, condiciones = ?, min = ?, max = ?, objetivo = ?, reglas = ? WHERE id = ?`,
  )
    .bind(...Object.values(v), e.id)
    .run();
  await anotar(c, 'cambiar', e, `de ${e.min ?? '—'} a ${e.max ?? '—'} pasa a ${v.min ?? '—'} a ${v.max ?? '—'}`);
  return reply<'putEstudiosById'>(c, { ok: true });
});

interface Nuevo {
  fecha: string;
  control_id: number | null;
  valores: number[];
  tamano: number | null;
}
/** Los pone detrás de los que hay. Si otra persona ha añadido entretanto, no se mezclan: se vuelve a intentar. */
async function guardarPuntos(db: D1Database, e: Estudio, nuevos: readonly Nuevo[]): Promise<void> {
  if (!nuevos.length) return;
  if (e.puntos + nuevos.length > MAX_PUNTOS)
    fail(400, `Un estudio lleva como mucho ${MAX_PUNTOS} puntos: empieza otro`);
  await db.batch([
    exigir(db, '(SELECT COUNT(*) FROM estudio_puntos WHERE estudio_id = ?) = ?', e.id, e.puntos),
    db
      .prepare(
        `INSERT INTO estudio_puntos (estudio_id, numero, fecha, control_id, valores, tamano)
         SELECT ?1, ?2 + key + 1, value ->> 'fecha', value ->> 'control_id', value -> 'valores', value ->> 'tamano'
         FROM json_each(?3)`,
      )
      .bind(e.id, e.puntos, JSON.stringify(nuevos)),
  ]);
}

/** Una fila por punto: las medidas del grupo, o cuántas malas y de cuántas. */
estudios.post('/:id/puntos', async (c) => {
  const e = await paraCambiar(c);
  const b = await readOpBody<'postEstudiosByIdPuntos'>(c);
  const fecha = b.fecha ? (isoDate(b.fecha) ?? fail(400, 'Fecha no válida')) : nowStamp().slice(0, 10);
  const filas = Array.isArray(b.filas) ? b.filas : [];
  if (!filas.length) fail(400, 'No hay ninguna medida');
  if (filas.length > MAX_FILAS) fail(400, `De una vez, como mucho ${MAX_FILAS} filas`);
  const medidas = esDeMedidas(e.grafico);
  const cuantos = llevaTamano(e.grafico) ? 2 : medidas ? e.tamano : 1;
  const nuevos = filas.map((f, i): Nuevo => {
    const mal = (que: string): never => fail(400, `Fila ${i + 1}: ${que}`);
    if (!Array.isArray(f) || f.length !== cuantos || !f.every((x) => Number.isFinite(x) && Math.abs(x) <= 1e12))
      mal(cuantos === 1 ? 'tiene que haber un número' : `tiene que haber ${cuantos} números`);
    if (medidas) return { fecha, control_id: null, valores: f, tamano: null };
    const [valor, n] = [f[0]!, f[1] ?? null];
    if (valor < 0 || !Number.isInteger(valor)) mal('las piezas o los defectos se cuentan enteros');
    if (n !== null && (n < 1 || !Number.isInteger(n))) mal('di de cuántas');
    const tope = e.grafico === 'p' ? n : e.grafico === 'np' ? e.tamano : null;
    if (tope !== null && valor > tope) mal(`no puede haber más malas que las ${tope} que se miraron`);
    return { fecha, control_id: null, valores: [valor], tamano: n };
  });
  await guardarPuntos(c.env.DB, e, nuevos);
  return reply<'postEstudiosByIdPuntos'>(c, { nuevos: nuevos.length });
});

/**
 * Trae los controles terminados que faltan, por orden. Un control es un punto (o uno por pieza si van sueltas), porque
 * lo que se mide junto es lo que se compara. Los repetidos no entran: contarían dos veces las mismas piezas.
 */
estudios.post('/:id/traer', async (c) => {
  const e = await paraCambiar(c);
  const db = c.env.DB;
  if (!e.plan_id) fail(409, 'Este estudio no sale de un plan de control');
  const { results } = await db
    .prepare(
      `SELECT k.id, k.terminado,
         json_group_array(json_array(m.pieza, m.valor, m.resultado)) AS medidas
       FROM controles k JOIN control_plan_versiones v ON v.id = k.version_id
       JOIN json_each(v.caracteristicas) x ON x.value ->> 'nombre' = ?2
       JOIN control_medidas m ON m.control_id = k.id AND m.clave = x.value ->> 'clave'
       WHERE k.plan_id = ?1 AND k.estado IN ('por_decidir', 'decidido') AND k.repite_id IS NULL
         AND (?3 = 0 OR (x.value ->> 'tipo' = 'numero' AND x.value ->> 'unidad' = ?4))
         AND NOT EXISTS (SELECT 1 FROM control_medidas s WHERE s.sustituye_a = m.id)
         AND k.id NOT IN (SELECT control_id FROM estudio_puntos WHERE estudio_id = ?5 AND control_id IS NOT NULL)
       GROUP BY k.id ORDER BY k.terminado, k.id LIMIT ?6`,
    )
    .bind(e.plan_id, e.caracteristica, esDeMedidas(e.grafico) ? 1 : 0, e.unidad, e.id, MAX_FILAS)
    .all<{ id: number; terminado: string; medidas: string }>();
  let saltados = 0;
  const nuevos = results.flatMap((k): Nuevo[] => {
    const ms = (JSON.parse(k.medidas) as [number, number | null, string][]).sort((a, b) => a[0] - b[0]);
    const punto = (valores: number[], tamano: number | null = null): Nuevo => ({
      ...{ fecha: k.terminado.slice(0, 10), control_id: k.id, valores, tamano },
    });
    const valores = ms.flatMap(([, v]) => (v === null ? [] : [v]));
    if (e.grafico === 'x_mr' && valores.length) return valores.map((v) => punto([v]));
    if (esDeMedidas(e.grafico) && e.grafico !== 'x_mr' && valores.length >= e.tamano)
      return [punto(valores.slice(0, e.tamano))];
    if (!esDeMedidas(e.grafico)) {
      const seguras = ms.filter(([, , r]) => r !== 'indeterminado');
      const malas = seguras.filter(([, , r]) => r === 'no_conforme').length;
      if (e.grafico === 'p' && seguras.length) return [punto([malas], seguras.length)];
      if (e.grafico === 'np' && seguras.length === e.tamano) return [punto([malas])];
    }
    saltados++;
    return [];
  });
  await guardarPuntos(db, e, nuevos);
  return reply<'postEstudiosByIdTraer'>(c, { nuevos: nuevos.length, saltados });
});

/** Un punto solo se aparta con su causa, y se sigue viendo. La nota dice qué se vio y qué se hizo. */
estudios.put('/:id/puntos/:numero', async (c) => {
  const e = await paraCambiar(c);
  const numero = param(c, 'numero');
  const b = await readOpBody<'putEstudiosByIdPuntosByNumero'>(c);
  const apartado = b.apartado === true;
  const motivo = apartado ? text(b.motivo, 'por qué se aparta', 500) : '';
  const u = c.get('user');
  const antes =
    (await c.env.DB.prepare('SELECT id, apartado, motivo, nota FROM estudio_puntos WHERE estudio_id = ? AND numero = ?')
      .bind(e.id, numero)
      .first<{ id: number; apartado: number; motivo: string; nota: string }>()) ?? fail(404, 'Ese punto no existe');
  const nota = b.nota === undefined ? antes.nota : optionalText(b.nota, 1000);
  await c.env.DB.prepare(
    `UPDATE estudio_puntos SET
       apartado_por = CASE WHEN ?1 = 0 THEN NULL WHEN apartado = 1 AND motivo = ?2 THEN apartado_por ELSE ?4 END,
       nota_por = CASE WHEN ?3 = '' THEN NULL WHEN nota = ?3 THEN nota_por ELSE ?4 END,
       apartado = ?1, motivo = ?2, nota = ?3 WHERE id = ?5`,
  )
    .bind(apartado ? 1 : 0, motivo, nota, u.id, antes.id)
    .run();
  if ((antes.apartado === 1) !== apartado || antes.motivo !== motivo)
    await anotar(c, 'apartar', e, `${apartado ? 'apartado' : 'recuperado'} el punto ${numero}`, motivo);
  return reply<'putEstudiosByIdPuntosByNumero'>(c, { ok: true });
});

/** Desde aquí los límites no se mueven con lo que llegue: es como se ve si el proceso cambia. */
estudios.post('/:id/limites', async (c) => {
  const e = await paraCambiar(c);
  const db = c.env.DB;
  const b = await readOpBody<'postEstudiosByIdLimites'>(c);
  const motivo = text(b.motivo, 'por qué valen estos límites', 500);
  const puntos = await leerPuntos(db, e.id);
  const base = calcularBase(aDatos(puntos), e.grafico, e.tamano) ?? fail(409, 'Todavía no hay bastantes medidas');
  await db.batch([
    exigir(
      db,
      "(SELECT COUNT(*) || ':' || SUM(apartado) FROM estudio_puntos WHERE estudio_id = ?) = ?",
      e.id,
      `${puntos.length}:${puntos.filter((p) => p.apartado).length}`,
    ),
    db
      .prepare(
        `INSERT INTO estudio_limites (estudio_id, numero, centro, sigma, hasta, puntos, motivo, aprobado_por)
         VALUES (?1, (SELECT COALESCE(MAX(numero), 0) + 1 FROM estudio_limites WHERE estudio_id = ?1), ?2, ?3, ?4, ?5, ?6, ?7)`,
      )
      .bind(
        ...[e.id, base.centro, base.sigma, puntos.at(-1)!.numero, puntos.filter((p) => !p.apartado).length],
        ...[motivo, c.get('user').id],
      ),
  ]);
  await anotar(c, 'limites', e, `límites fijados con los puntos hasta el ${puntos.at(-1)!.numero}`, motivo);
  return reply<'postEstudiosByIdLimites'>(c, { ok: true });
});

estudios.post('/:id/conclusion', async (c) => {
  const e = await paraCambiar(c);
  const texto = optionalText((await readOpBody<'postEstudiosByIdConclusion'>(c)).texto, 2000);
  await c.env.DB.prepare('UPDATE estudios_proceso SET conclusion = ?, concluido_por = ?, concluido = ? WHERE id = ?')
    .bind(texto, texto ? c.get('user').id : null, texto ? nowStamp() : null, e.id)
    .run();
  await anotar(c, 'conclusion', e, texto ? 'conclusión escrita' : 'conclusión quitada');
  return reply<'postEstudiosByIdConclusion'>(c, { ok: true });
});

estudios.post('/:id/estado', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const e = await buscar(c);
  const archivado = (await readOpBody<'postEstudiosByIdEstado'>(c)).archivado === true;
  await c.env.DB.prepare('UPDATE estudios_proceso SET archivado = ? WHERE id = ?')
    .bind(archivado ? 1 : 0, e.id)
    .run();
  await anotar(c, 'cambiar', e, archivado ? 'archivado' : 'recuperado');
  return reply<'postEstudiosByIdEstado'>(c, { ok: true });
});
