import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalDate, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { SQL_COSTE_TOTAL } from '../../costes/domain/coste.ts';
import { type Cuota, diasDeCuota } from '../../costes/domain/cuotas.ts';
import { COLUMNAS_ACCION, DESDE_ACCION } from '../../mejora/infra/http.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import type { Tiempos } from '../../servicios/domain/tiempos.ts';
import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { agrupar, DECISIONES, type Quien, type Trabajo } from '../domain/externalizacion.ts';

/**
 * Revisiones de lo que se encarga fuera: cómo ha ido un proveedor en un periodo al lado del personal propio y de los
 * demás, qué se decide y qué se hace. Se monta en /api/externalizacion. Aprobar una no cambia nada por sí solo: los
 * contratos, los planes y a quién se encarga se cambian en su sitio.
 */
export const externalizacion = new Hono<AppEnv>();
externalizacion.use('*', conPermiso('proveedores.ver'));

type Lista = OpResponse<'getExternalizacion'>;
type Ficha = OpResponse<'getExternalizacionById'>;
type Resultado = Ficha['resultado'];

/** El proveedor de la orden: el del contrato o la garantía y, si no hay, al que se le encargó. */
const PROVEEDOR = `CASE WHEN o.ejecucion <> 'interna' OR o.cobertura_id IS NOT NULL
  THEN COALESCE(cb.proveedor_id, o.proveedor_id) END`;

/** Lo que pide quien revisa: el proveedor, quizá un contrato suyo, y las fechas. */
async function leerQue(c: Context<AppEnv>, b: Record<string, unknown>) {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const id = optionalId(b.proveedor_id, 'Proveedor') ?? fail(400, 'Falta el proveedor');
  const proveedor =
    (await db.prepare('SELECT id, nombre FROM proveedores WHERE id = ?').bind(id).first<{
      id: number;
      nombre: string;
    }>()) ?? fail(400, 'Ese proveedor no existe');
  const cobertura_id = optionalId(b.cobertura_id, 'Contrato');
  if (
    cobertura_id !== null &&
    !(await db
      .prepare('SELECT 1 FROM coberturas WHERE id = ? AND organizacion_id = ? AND proveedor_id = ?')
      .bind(cobertura_id, org, id)
      .first())
  )
    fail(400, 'Ese contrato no es de ese proveedor');
  const hoy = nowStamp().slice(0, 10);
  const hasta = optionalDate(b.hasta, 'Hasta') ?? hoy;
  const desde = optionalDate(b.desde, 'Desde') ?? sumarDias(hasta, -364);
  if (desde > hasta) fail(400, 'La fecha de inicio es posterior a la del final');
  if (hasta > hoy) fail(400, 'Todavía no se puede revisar lo que no ha pasado');
  return { proveedor, cobertura_id, desde, hasta };
}

/**
 * Lo que ha hecho el proveedor en esas fechas y, para comparar, los trabajos del mismo tipo en máquinas de la misma clase
 * que ha hecho el personal propio u otros proveedores.
 */
async function calcular(
  c: Context<AppEnv>,
  { proveedor, cobertura_id, desde, hasta }: Awaited<ReturnType<typeof leerQue>>,
): Promise<Resultado> {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const valores = [org, proveedor.id, cobertura_id, desde, hasta];
  const ACABADAS = `ordenes o JOIN activos a ON a.id = o.activo_id LEFT JOIN coberturas cb ON cb.id = o.cobertura_id
    WHERE a.organizacion_id = ?1 AND o.estado IN ('terminada', 'cerrada') AND date(o.fin) BETWEEN ?4 AND ?5`;
  const SUYAS = `suyas AS (SELECT o.id, o.activo_id, a.clase_id, o.tipo FROM ${ACABADAS}
    AND ${PROVEEDOR} = ?2 AND (?3 IS NULL OR o.cobertura_id = ?3))`;
  const [{ results: trabajos }, { results: tiempos }, { results: contratos }, maquinas] = await Promise.all([
    db
      .prepare(
        `WITH ${SUYAS}
         SELECT CASE WHEN o.id IN (SELECT id FROM suyas) THEN 'suyo' WHEN ${PROVEEDOR} IS NULL THEN 'propio'
             ELSE 'otros' END AS quien,
           ${SQL_COSTE_TOTAL} AS coste, o.horas_parada, o.tipo = 'correctiva' AS correctiva,
           o.tipo = 'correctiva' AND EXISTS (SELECT 1 FROM ordenes r WHERE r.activo_id = o.activo_id
             AND r.elemento_id = o.elemento_id AND r.tipo = 'correctiva' AND r.sigue_a IS NULL AND r.parte_de IS NULL AND r.id <> o.id
             AND r.estado <> 'cancelada' AND r.creada > o.fin AND julianday(r.creada) - julianday(o.fin) <= 30) AS repite
         FROM ${ACABADAS} AND o.tipo IN (SELECT tipo FROM suyas)
           AND (o.activo_id IN (SELECT activo_id FROM suyas) OR a.clase_id IN (SELECT clase_id FROM suyas))
           AND (o.id IN (SELECT id FROM suyas) OR ${PROVEEDOR} IS NOT ?2)`,
      )
      .bind(...valores)
      .all<Trabajo>(),
    db
      .prepare(
        `SELECT t.avisado, t.llega, t.resuelve, t.espera_horas, t.horas_llegada, t.horas_solucion
         FROM orden_tiempos_proveedor t JOIN ordenes o ON o.id = t.orden_id JOIN activos a ON a.id = o.activo_id
         LEFT JOIN coberturas cb ON cb.id = o.cobertura_id
         WHERE a.organizacion_id = ?1 AND date(t.avisado) BETWEEN ?4 AND ?5 AND o.estado <> 'cancelada'
           AND ${PROVEEDOR} = ?2 AND (?3 IS NULL OR o.cobertura_id = ?3)`,
      )
      .bind(...valores)
      .all<Tiempos>(),
    db
      .prepare(
        `SELECT x.* FROM coberturas x WHERE x.organizacion_id = ? AND x.proveedor_id = ? AND x.clase = 'contrato'
           AND (?3 IS NULL OR x.id = ?3)`,
      )
      .bind(org, proveedor.id, cobertura_id)
      .all<Cuota>(),
    db
      .prepare(
        `WITH ${SUYAS} SELECT COUNT(*) AS n, COALESCE(SUM(criticidad = 'A'), 0) AS criticas FROM activos
         WHERE id IN (SELECT activo_id FROM suyas)`,
      )
      .bind(...valores)
      .first<{ n: number; criticas: number }>(),
  ]);
  const cuotas = contratos.reduce((s, x) => s + (x.cuota ?? 0) * diasDeCuota(x, desde, hasta).length, 0);
  const ahora = nowStamp();
  const de = (quien: Quien) =>
    agrupar(trabajos, quien, quien === 'suyo' ? tiempos : [], quien === 'suyo' ? cuotas : 0, ahora);
  return {
    ...{ suyo: de('suyo'), propio: de('propio'), otros: de('otros') },
    ...{ maquinas: maquinas!.n, criticas: maquinas!.criticas, cuotas: Math.round(cuotas * 100) / 100 },
  };
}

/** Sin permiso para ver los costes, las cifras en euros no salen del servidor. */
function paraQuien(c: Context<AppEnv>, r: Resultado): Resultado {
  if (tiene(c.get('user'), 'costes.ver')) return r;
  const sin = { coste: null, coste_medio: null };
  const { suyo, propio, otros } = r;
  return { ...r, cuotas: null, suyo: { ...suyo, ...sin }, propio: { ...propio, ...sin }, otros: { ...otros, ...sin } };
}

const COLUMNAS = `x.id, x.proveedor_id, p.nombre AS proveedor, x.cobertura_id, cb.titulo AS contrato, x.desde, x.hasta,
  x.decision, x.proxima, x.estado, x.creado, q.nombre AS creado_por`;
const DESDE = `externalizacion_revisiones x JOIN proveedores p ON p.id = x.proveedor_id
  LEFT JOIN coberturas cb ON cb.id = x.cobertura_id LEFT JOIN usuarios q ON q.id = x.creado_por`;
const enlace = (id: number) => `/proveedores/revisiones/${id}`;

externalizacion.get('/', async (c) => {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const hoy = nowStamp().slice(0, 10);
  const [{ results: revisiones }, { results: sin_revisar }] = await Promise.all([
    db
      .prepare(`SELECT ${COLUMNAS} FROM ${DESDE} WHERE x.organizacion_id = ? ORDER BY x.id DESC LIMIT 500`)
      .bind(org)
      .all<Lista['revisiones'][number]>(),
    // A quien se le ha encargado algo en el último año y no se ha mirado nunca, o ya toca otra vez.
    db
      .prepare(
        `WITH ultima AS (SELECT proveedor_id, MAX(id) AS id FROM externalizacion_revisiones
           WHERE organizacion_id = ?1 AND estado = 'aprobada' GROUP BY proveedor_id),
         hechos AS (SELECT ${PROVEEDOR} AS proveedor_id, COUNT(*) AS trabajos FROM ordenes o
           JOIN activos a ON a.id = o.activo_id LEFT JOIN coberturas cb ON cb.id = o.cobertura_id
           WHERE a.organizacion_id = ?1 AND o.estado IN ('terminada', 'cerrada') AND date(o.fin) >= ?2
           GROUP BY 1 HAVING ${PROVEEDOR} IS NOT NULL)
         SELECT p.id, p.nombre, h.trabajos, r.proxima FROM hechos h JOIN proveedores p ON p.id = h.proveedor_id
         LEFT JOIN ultima u ON u.proveedor_id = p.id LEFT JOIN externalizacion_revisiones r ON r.id = u.id
         WHERE (r.id IS NULL OR r.proxima <= ?3) AND NOT EXISTS (SELECT 1 FROM externalizacion_revisiones z
           WHERE z.proveedor_id = p.id AND z.organizacion_id = ?1 AND z.estado = 'propuesta')
         ORDER BY h.trabajos DESC, p.nombre LIMIT 100`,
      )
      .bind(org, sumarDias(hoy, -365), hoy)
      .all<Lista['sin_revisar'][number]>(),
  ]);
  return reply<'getExternalizacion'>(c, { revisiones, sin_revisar });
});

/** Las cifras, antes de escribir nada. */
externalizacion.get('/cifras', async (c) => {
  const q = c.req.query();
  const que = await leerQue(c, {
    ...{ proveedor_id: Number(q.proveedor_id) || null, cobertura_id: Number(q.cobertura_id) || null },
    ...{ desde: q.desde, hasta: q.hasta },
  });
  const resultado = paraQuien(c, await calcular(c, que));
  return reply<'getExternalizacionCifras'>(c, { desde: que.desde, hasta: que.hasta, resultado });
});

externalizacion.post('/', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postExternalizacion'>(c);
  const que = await leerQue(c, b);
  const decision = oneOf(b.decision, DECISIONES, 'Qué se propone');
  const motivo = text(b.motivo, 'por qué', 2000);
  const riesgos = optionalText(b.riesgos, 2000);
  const proxima = optionalDate(b.proxima, 'Cuándo se vuelve a mirar');
  if (proxima !== null && proxima <= nowStamp().slice(0, 10)) fail(400, 'La próxima vez tiene que ser más adelante');
  const resultado = await calcular(c, que);
  const [, fila] = await db.batch([
    exigir(
      db,
      `NOT EXISTS (SELECT 1 FROM externalizacion_revisiones WHERE organizacion_id = ? AND proveedor_id = ?
         AND cobertura_id IS ? AND estado = 'propuesta')`,
      ...[org, que.proveedor.id, que.cobertura_id],
    ),
    db
      .prepare(
        `INSERT INTO externalizacion_revisiones (organizacion_id, proveedor_id, cobertura_id, desde, hasta, resultado,
           riesgos, decision, motivo, proxima, creado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        ...[org, que.proveedor.id, que.cobertura_id, que.desde, que.hasta, JSON.stringify(resultado), riesgos],
        ...[decision, motivo, proxima, u.id],
      ),
    ...sentenciasNotificar(db, {
      ...{ para: 'catalogos.gestionar', organizacion: org, salvo: u.id, tipo: 'contrato' },
      texto: `Hay una revisión de ${que.proveedor.nombre} por aprobar`.slice(0, 300),
      enlace: '/proveedores/revisiones',
    }),
  ]);
  return reply<'postExternalizacion'>(c, { id: fila!.meta.last_row_id }, 201);
});

type Guardada = Omit<Ficha, 'resultado' | 'acciones' | 'antes' | 'puede_aprobar' | 'puede_encargar'> & {
  resultado: string;
  autor: number | null;
};
const SQL_FICHA = `SELECT ${COLUMNAS}, x.resultado, x.riesgos, x.motivo, x.respuesta, x.decidida,
  d.nombre AS decidida_por, x.creado_por AS autor FROM ${DESDE} LEFT JOIN usuarios d ON d.id = x.decidida_por`;
const buscar = async (c: Context<AppEnv>): Promise<Guardada> =>
  (await c.env.DB.prepare(`${SQL_FICHA} WHERE x.organizacion_id = ? AND x.id = ?`)
    .bind(orgDe(c.get('user')), param(c))
    .first<Guardada>()) ?? fail(404, 'Esa revisión no existe');
/** Seguir igual lo cierra quien lo propuso; cambiar algo lo aprueba otra persona. */
const puedeAprobar = (c: Context<AppEnv>, x: Guardada) =>
  x.estado === 'propuesta' &&
  tiene(c.get('user'), 'catalogos.gestionar') &&
  (x.decision === 'seguir' || x.autor !== c.get('user').id);

externalizacion.get('/:id', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const { autor, ...x } = await buscar(c);
  const [{ results: acciones }, antes] = await Promise.all([
    db
      .prepare(`SELECT ${COLUMNAS_ACCION} ${DESDE_ACCION} WHERE x.externalizacion_id = ? ORDER BY x.id LIMIT 200`)
      .bind(x.id)
      .all<Ficha['acciones'][number]>(),
    db
      .prepare(
        `SELECT id, desde, hasta, decision, resultado FROM externalizacion_revisiones WHERE organizacion_id = ?
           AND proveedor_id = ? AND cobertura_id IS ? AND estado = 'aprobada' AND id < ? ORDER BY id DESC LIMIT 1`,
      )
      .bind(orgDe(u), x.proveedor_id, x.cobertura_id, x.id)
      .first<Omit<NonNullable<Ficha['antes']>, 'resultado'> & { resultado: string }>(),
  ]);
  const leer = (r: string) => paraQuien(c, JSON.parse(r) as Resultado);
  return reply<'getExternalizacionById'>(c, {
    ...{ ...x, resultado: leer(x.resultado), acciones },
    antes: antes && { ...antes, resultado: leer(antes.resultado) },
    puede_aprobar: puedeAprobar(c, { ...x, autor }),
    puede_encargar: x.estado !== 'descartada' && tiene(u, 'ordenes.planificar'),
  });
});

externalizacion.post('/:id/estado', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const x = await buscar(c);
  const b = await readOpBody<'postExternalizacionByIdEstado'>(c);
  const accion = oneOf(b.accion, ['aprobar', 'descartar'] as const, 'Acción');
  if (x.estado !== 'propuesta') fail(409, 'Ya está decidida');
  if (accion === 'aprobar' && !puedeAprobar(c, x)) fail(403, 'Propone un cambio: lo aprueba otra persona');
  const respuesta = accion === 'descartar' ? text(b.respuesta, 'por qué no', 1000) : optionalText(b.respuesta, 1000);
  await db.batch([
    exigir(db, `(SELECT estado FROM externalizacion_revisiones WHERE id = ?) = 'propuesta'`, x.id),
    db
      .prepare(
        'UPDATE externalizacion_revisiones SET estado = ?, respuesta = ?, decidida_por = ?, decidida = ? WHERE id = ?',
      )
      .bind(accion === 'aprobar' ? 'aprobada' : 'descartada', respuesta, u.id, nowStamp(), x.id),
    ...(x.autor === null
      ? []
      : sentenciasNotificar(db, {
          ...{ para: [x.autor], organizacion: orgDe(u), salvo: u.id, tipo: 'contrato', enlace: enlace(x.id) },
          texto: `La revisión de ${x.proveedor} se ha ${accion === 'aprobar' ? 'aprobado' : 'descartado'}`.slice(
            0,
            300,
          ),
        })),
    auditar(c, {
      ...{ accion: 'externalizacion.decidir', modulo: 'proveedores', objeto: `proveedor:${x.proveedor_id}` },
      ...{ detalle: `${accion}: ${x.decision}`, motivo: respuesta },
    }),
  ]);
  return reply<'postExternalizacionByIdEstado'>(c, { ok: true });
});
