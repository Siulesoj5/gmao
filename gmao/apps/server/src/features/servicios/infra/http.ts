import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requireModulo, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  isoDate,
  nowStamp,
  oneOf,
  optionalDate,
  optionalInteger,
  optionalNumber,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { SessionUser } from '../../../shared/user.ts';
import type { Estado } from '../../ordenes/domain/estados.ts';
import { apunteHistorial, buscarOrden } from '../../ordenes/infra/d1-repo.ts';
import { sentenciasExternalizar } from '../../ordenes/infra/externalizar.ts';
import { comprobarHomologado } from '../../proveedores/infra/http.ts';
import {
  ESTADOS_RECLAMACION,
  type EstadoReclamacion,
  PASOS_RECLAMACION,
  PIDE,
  pideMotivoOferta,
} from '../domain/reglas.ts';
import { medidas, type Tiempos } from '../domain/tiempos.ts';

/** Lo que se trata con el proveedor de una orden: ofertas, tiempos y reclamaciones. Se monta en /api/ordenes. */
export const servicios = new Hono<AppEnv>();

type R = OpResponse<'getOrdenesByIdServicios'>;
type Orden = Awaited<ReturnType<typeof buscarOrden>>;
const ACABADA = ['terminada', 'cerrada', 'cancelada'];
const hoy = () => nowStamp().slice(0, 10);

/** Las ofertas las ve quien encarga o quien decide el gasto; los precios de unos no son cosa de todos. */
const veOfertas = (u: SessionUser) =>
  tiene(u, 'ordenes.planificar') || tiene(u, 'compras.aprobar') || tiene(u, 'costes.ver');

const OFERTAS = `SELECT x.id, x.proveedor_id, p.nombre AS proveedor, x.version, x.estado, x.pide, x.limite, x.recibida,
  x.importe, x.plazo_dias, x.garantia_meses, x.valida_hasta, x.referencia, x.excluye, x.motivo, x.decidida,
  d.nombre AS decidida_por
  FROM ofertas x JOIN proveedores p ON p.id = x.proveedor_id LEFT JOIN usuarios d ON d.id = x.decidida_por
  WHERE x.orden_id = ?`;
type Oferta = NonNullable<R['ofertas']>[number];

const RECLAMACIONES = `SELECT x.id, x.cobertura_id, cb.titulo AS cobertura, p.nombre AS proveedor, x.pide, x.detalle,
  x.estado, x.enviada, x.referencia, x.importe, x.importe_aceptado, x.respuesta, x.respondida, x.resultado, x.cerrada
  FROM reclamaciones x JOIN coberturas cb ON cb.id = x.cobertura_id JOIN proveedores p ON p.id = cb.proveedor_id
  WHERE x.orden_id = ?`;
type Reclamacion = R['reclamaciones'][number];

servicios.get('/:id/servicios', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const o = await buscarOrden(db, param(c), u);
  const [ofertas, tiempos, reclamaciones] = await Promise.all([
    veOfertas(u)
      ? db
          .prepare(`${OFERTAS} ORDER BY x.estado IN ('sustituida', 'no_recibida'), x.importe IS NULL, x.importe, x.id`)
          .bind(o.id)
          .all<Oferta>()
      : null,
    db
      .prepare('SELECT * FROM orden_tiempos_proveedor WHERE orden_id = ?')
      .bind(o.id)
      .first<Tiempos & { espera_motivo: string }>(),
    db.prepare(`${RECLAMACIONES} ORDER BY x.id DESC`).bind(o.id).all<Reclamacion>(),
  ]);
  const ve = tiene(u, 'costes.ver');
  return reply<'getOrdenesByIdServicios'>(c, {
    ofertas: ofertas?.results ?? null,
    tiempos: tiempos && {
      ...{ avisado: tiempos.avisado, llega: tiempos.llega, resuelve: tiempos.resuelve },
      ...{ espera_horas: tiempos.espera_horas, espera_motivo: tiempos.espera_motivo },
      ...medidas(tiempos, nowStamp()),
    },
    reclamaciones: reclamaciones.results.map((x) => (ve ? x : { ...x, importe: null, importe_aceptado: null })),
  });
});

/** Quien planifica, con el módulo de externos. Con `abierta`, solo mientras la orden no está terminada. */
async function encargando(c: Context<AppEnv>, abierta = true): Promise<Orden> {
  requirePermiso(c, 'ordenes.planificar');
  requireModulo(c, 'externos');
  const o = await buscarOrden(c.env.DB, param(c), c.get('user'));
  if (abierta && ACABADA.includes(o.estado)) fail(409, 'La orden ya está terminada');
  return o;
}
/** El contrato o la garantía con que se hace la orden. */
const coberturaDe = async (db: D1Database, orden: number) =>
  (await db.prepare('SELECT cobertura_id AS id FROM ordenes WHERE id = ?').bind(orden).first<{ id: number | null }>())
    ?.id ?? null;
const apuntar = (c: Context<AppEnv>, o: Orden, que: string) =>
  apunteHistorial(c.env.DB, o.id, c.get('user').id, o.estado as Estado, o.estado as Estado, que);

/** Pedir oferta a uno o a varios. A quien ya tiene una sin contestar no se le pide otra vez. */
servicios.post('/:id/ofertas', async (c) => {
  const o = await encargando(c);
  const db = c.env.DB;
  const b = await readOpBody<'postOrdenesByIdOfertas'>(c);
  const ids = [...new Set((Array.isArray(b.proveedores) ? b.proveedores : []).map(Number))];
  if (!ids.length || ids.length > 10 || !ids.every((x) => Number.isInteger(x) && x > 0))
    fail(400, 'Elige entre 1 y 10 proveedores');
  const pide = text(b.pide, 'qué se pide', 2000);
  const limite = optionalDate(b.limite, 'Fecha límite');
  if (limite && limite < hoy()) fail(400, 'La fecha límite ya ha pasado');
  for (const id of ids) await comprobarHomologado(db, id, hoy());
  const { results: vivas } = await db
    .prepare(
      `SELECT p.nombre FROM ofertas x JOIN proveedores p ON p.id = x.proveedor_id
       WHERE x.orden_id = ? AND x.estado IN ('pedida', 'recibida', 'elegida')
         AND x.proveedor_id IN (SELECT value FROM json_each(?))`,
    )
    .bind(o.id, JSON.stringify(ids))
    .all<{ nombre: string }>();
  if (vivas.length) fail(409, `Ya hay una oferta de ${vivas.map((x) => x.nombre).join(', ')}`);
  await db.batch([
    db
      .prepare(
        `INSERT INTO ofertas (orden_id, proveedor_id, pide, limite, creado_por)
         SELECT ?, value, ?, ?, ? FROM json_each(?)`,
      )
      .bind(o.id, pide, limite, c.get('user').id, JSON.stringify(ids)),
    apuntar(c, o, ids.length === 1 ? 'Oferta pedida a un proveedor' : `Oferta pedida a ${ids.length} proveedores`),
  ]);
  return reply<'postOrdenesByIdOfertas'>(c, { ok: true }, 201);
});

async function buscarOferta(c: Context<AppEnv>, o: Orden): Promise<Oferta> {
  return (
    (await c.env.DB.prepare(`${OFERTAS} AND x.id = ?`).bind(o.id, param(c, 'oferta')).first<Oferta>()) ??
    fail(404, 'Esa oferta no existe')
  );
}

/** Lo que ha contestado. Si ya había contestado, la anterior se guarda como sustituida y entra una versión nueva. */
servicios.put('/:id/ofertas/:oferta', async (c) => {
  const o = await encargando(c);
  const db = c.env.DB;
  const x = await buscarOferta(c, o);
  if (!['pedida', 'recibida', 'no_recibida'].includes(x.estado)) fail(409, 'Esa oferta ya no se cambia');
  const b = await readOpBody<'putOrdenesByIdOfertasByOferta'>(c);
  const igual = exigir(db, '(SELECT estado FROM ofertas WHERE id = ?) = ?', x.id, x.estado);
  if (b.no_llega) {
    if (x.estado !== 'pedida') fail(409, 'Esa oferta sí llegó');
    await db.batch([igual, db.prepare(`UPDATE ofertas SET estado = 'no_recibida' WHERE id = ?`).bind(x.id)]);
    return reply<'putOrdenesByIdOfertasByOferta'>(c, { ok: true });
  }
  const importe = optionalNumber(b.importe, 'Importe', 0, 10_000_000) ?? fail(400, 'Falta el importe');
  const f = {
    importe: Math.round(importe * 100) / 100,
    plazo_dias: optionalInteger(b.plazo_dias, 'Plazo', 0, 1000),
    garantia_meses: optionalInteger(b.garantia_meses, 'Garantía', 0, 240),
    valida_hasta: optionalDate(b.valida_hasta, 'Válida hasta'),
    referencia: optionalText(b.referencia, 80),
    excluye: optionalText(b.excluye, 1000),
    recibida: nowStamp(),
  };
  const claves = Object.keys(f);
  await db.batch([
    igual,
    ...(x.estado === 'recibida'
      ? [
          db.prepare(`UPDATE ofertas SET estado = 'sustituida' WHERE id = ?`).bind(x.id),
          db
            .prepare(
              `INSERT INTO ofertas (orden_id, proveedor_id, pide, limite, creado_por, version, estado, ${claves.join(', ')})
               VALUES (?, ?, ?, ?, ?, ?, 'recibida', ${claves.map(() => '?').join(', ')})`,
            )
            .bind(o.id, x.proveedor_id, x.pide, x.limite, c.get('user').id, x.version + 1, ...Object.values(f)),
        ]
      : [
          db
            .prepare(`UPDATE ofertas SET estado = 'recibida', ${claves.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`)
            .bind(...Object.values(f), x.id),
        ]),
  ]);
  return reply<'putOrdenesByIdOfertasByOferta'>(c, { ok: true });
});

/** Elegir una: el trabajo pasa a ese proveedor con su precio, y el gasto se aprueba aparte, como siempre. */
servicios.post('/:id/ofertas/:oferta/elegir', async (c) => {
  const o = await encargando(c);
  const db = c.env.DB;
  const u = c.get('user');
  const x = await buscarOferta(c, o);
  if (x.estado !== 'recibida' || x.importe === null) fail(409, 'Solo se elige una oferta recibida');
  if (x.valida_hasta && x.valida_hasta < hoy()) fail(409, 'Esa oferta ha caducado: pide que la renueven');
  await comprobarHomologado(db, x.proveedor_id, hoy());
  const b = await readOpBody<'postOrdenesByIdOfertasByOfertaElegir'>(c);
  const { results } = await db
    .prepare(`SELECT id, importe, excluye FROM ofertas WHERE orden_id = ? AND estado IN ('recibida', 'elegida')`)
    .bind(o.id)
    .all<{ id: number; importe: number; excluye: string }>();
  const motivo = pideMotivoOferta({ id: x.id, importe: x.importe, excluye: x.excluye }, results)
    ? text(b.motivo, 'por qué se elige esta', 300)
    : optionalText(b.motivo, 300);
  const externa = o.ejecucion !== 'interna';
  const porque = externa ? o.motivo_externalizacion : text(b.motivo_externalizacion, 'por qué se encarga fuera', 20);
  if (
    !externa &&
    !(await db.prepare('SELECT 1 FROM motivos_externalizacion WHERE codigo = ? AND activo = 1').bind(porque).first())
  )
    fail(400, 'Ese motivo de externalización no existe');
  await db.batch([
    exigir(db, '(SELECT estado FROM ofertas WHERE id = ?) = ?', x.id, x.estado),
    db
      .prepare(
        `UPDATE ofertas SET estado = 'recibida', decidida = NULL, decidida_por = NULL, motivo = ''
         WHERE orden_id = ? AND estado = 'elegida'`,
      )
      .bind(o.id),
    db
      .prepare(`UPDATE ofertas SET estado = 'elegida', decidida = ?, decidida_por = ?, motivo = ? WHERE id = ?`)
      .bind(nowStamp(), u.id, motivo, x.id),
    ...sentenciasExternalizar(
      db,
      o,
      {
        ejecucion: externa ? o.ejecucion : 'externa',
        proveedor: x.proveedor_id,
        motivo: porque,
        presupuesto: x.importe,
      },
      u.id,
    ),
    apuntar(c, o, `Oferta elegida: ${x.proveedor}${motivo ? ` (${motivo})` : ''}`),
  ]);
  await auditar(c, {
    ...{ accion: 'servicios.elegir_oferta', modulo: 'externos', objeto: `orden:${o.id}`, detalle: x.proveedor, motivo },
  }).run();
  return reply<'postOrdenesByIdOfertasByOfertaElegir'>(c, { ok: true });
});

/** Un momento en UTC, no posterior a ahora. */
function momento(v: unknown, campo: string): string | null {
  if (v === undefined || v === null || v === '') return null;
  const t = typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(v) ? Date.parse(v) : NaN;
  if (Number.isNaN(t)) fail(400, `${campo}: esa fecha no es válida`);
  // Un minuto de margen: el reloj de quien lo apunta puede ir algo adelantado.
  if (t > Date.now() + 60_000) fail(400, `${campo}: todavía no ha llegado ese momento`);
  return nowStamp(new Date(t));
}

/** Cuándo se le avisó, cuándo llegó y cuándo lo dejó resuelto. */
servicios.put('/:id/tiempos-proveedor', async (c) => {
  const o = await encargando(c, false);
  if (['cerrada', 'cancelada'].includes(o.estado)) fail(409, 'La orden ya está cerrada');
  if (o.ejecucion === 'interna' && !(await coberturaDe(c.env.DB, o.id)))
    fail(409, 'Esta orden no la hace ningún proveedor');
  const b = await readOpBody<'putOrdenesByIdTiemposProveedor'>(c);
  const avisado = momento(b.avisado, 'Cuándo se le avisó') ?? fail(400, 'Falta cuándo se le avisó');
  const llega = momento(b.llega, 'Cuándo llegó');
  const resuelve = momento(b.resuelve, 'Cuándo lo resolvió');
  if ((llega && llega < avisado) || (resuelve && resuelve < (llega ?? avisado)))
    fail(400, 'El orden tiene que ser: se le avisa, llega y lo resuelve');
  const espera = optionalNumber(b.espera_horas, 'Horas de espera', 0, 10_000) ?? 0;
  const motivo = espera ? text(b.espera_motivo, 'por qué ha tenido que esperar', 300) : '';
  await c.env.DB.batch([
    // Las horas pactadas se copian la primera vez que las hay y ya no cambian.
    c.env.DB.prepare(
      `INSERT INTO orden_tiempos_proveedor (orden_id, avisado, llega, resuelve, espera_horas, espera_motivo,
         horas_llegada, horas_solucion)
       SELECT ?1, ?2, ?3, ?4, ?5, ?6, x.horas_llegada, x.horas_solucion
       FROM ordenes o LEFT JOIN coberturas x ON x.id = o.cobertura_id WHERE o.id = ?1
       ON CONFLICT (orden_id) DO UPDATE SET avisado = excluded.avisado, llega = excluded.llega,
         resuelve = excluded.resuelve, espera_horas = excluded.espera_horas, espera_motivo = excluded.espera_motivo,
         horas_llegada = COALESCE(horas_llegada, excluded.horas_llegada),
         horas_solucion = COALESCE(horas_solucion, excluded.horas_solucion)`,
    ).bind(o.id, avisado, llega, resuelve, espera, motivo),
    apuntar(c, o, `Tiempos del proveedor apuntados${espera ? `. Se descuentan ${espera} h: ${motivo}` : ''}`),
  ]);
  return reply<'putOrdenesByIdTiemposProveedor'>(c, { ok: true });
});

/** Reclamar a quien responde por contrato o garantía. También con la orden terminada: a veces se repara y se reclama. */
servicios.post('/:id/reclamaciones', async (c) => {
  const o = await encargando(c, false);
  if (o.estado === 'cancelada') fail(409, 'La orden está cancelada');
  const db = c.env.DB;
  const cobertura = await coberturaDe(db, o.id);
  if (!cobertura) fail(409, 'Di antes con qué contrato o garantía se hace la orden');
  const u = c.get('user');
  const b = await readOpBody<'postOrdenesByIdReclamaciones'>(c);
  const pide = oneOf(b.pide, PIDE, 'Qué se pide');
  const detalle = text(b.detalle, 'qué ha pasado', 2000);
  const enviada = isoDate(b.enviada) ?? fail(400, 'Falta cuándo se envió');
  if (enviada > hoy()) fail(400, 'Todavía no se ha enviado');
  const importe = pide === 'abono' ? optionalNumber(b.importe, 'Importe', 0.01, 10_000_000) : null;
  if (pide === 'abono' && importe === null) fail(400, 'Falta cuánto se pide');
  await db.batch([
    exigir(
      db,
      `NOT EXISTS (SELECT 1 FROM reclamaciones WHERE orden_id = ? AND estado IN ('enviada', 'aceptada', 'parcial'))`,
      o.id,
    ),
    db
      .prepare(
        `INSERT INTO reclamaciones (orden_id, cobertura_id, pide, detalle, enviada, referencia, importe, creado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(o.id, cobertura, pide, detalle, enviada, optionalText(b.referencia, 80), importe, u.id),
    apuntar(c, o, 'Reclamación enviada'),
  ]);
  await auditar(c, { accion: 'servicios.reclamar', modulo: 'externos', objeto: `orden:${o.id}`, detalle: pide }).run();
  return reply<'postOrdenesByIdReclamaciones'>(c, { ok: true }, 201);
});

const NOMBRES: Record<EstadoReclamacion, string> = {
  enviada: 'enviada',
  aceptada: 'aceptada',
  parcial: 'aceptada en parte',
  rechazada: 'rechazada',
  resuelta: 'resuelta',
  retirada: 'retirada',
};

/** Lo que contesta el proveedor y cómo acaba. Si devuelve dinero, entra en los costes como dinero que vuelve. */
servicios.post('/:id/reclamaciones/:reclamacion/paso', async (c) => {
  const o = await encargando(c, false);
  const db = c.env.DB;
  const u = c.get('user');
  const x =
    (await db.prepare(`${RECLAMACIONES} AND x.id = ?`).bind(o.id, param(c, 'reclamacion')).first<Reclamacion>()) ??
    fail(404, 'Esa reclamación no existe');
  const b = await readOpBody<'postOrdenesByIdReclamacionesByReclamacionPaso'>(c);
  const a = oneOf(b.a, ESTADOS_RECLAMACION, 'Paso');
  if (!PASOS_RECLAMACION[x.estado].includes(a)) fail(409, 'La reclamación no puede pasar a eso');
  const igual = exigir(db, '(SELECT estado FROM reclamaciones WHERE id = ?) = ?', x.id, x.estado);
  const historia = apuntar(c, o, `Reclamación ${NOMBRES[a]}`);
  if (a === 'resuelta' || a === 'retirada') {
    const resultado = text(b.texto, a === 'resuelta' ? 'cómo ha quedado' : 'por qué se retira', 1000);
    const vuelve = a === 'resuelta' && x.pide === 'abono' ? (x.importe_aceptado ?? 0) : 0;
    if (vuelve) requirePermiso(c, 'costes.gestionar');
    await db.batch([
      igual,
      ...(vuelve
        ? [
            db
              .prepare(
                `INSERT INTO cargos (organizacion_id, fecha, clase, partida, concepto, importe, activo_id, orden_id,
                   cobertura_id, documento, creado_por) VALUES (?, ?, 'recuperacion', 'externo', ?, ?, ?, ?, ?, ?, ?)`,
              )
              .bind(
                ...[orgDe(u), hoy(), `Abono de ${x.proveedor} por la orden ${o.id}`.slice(0, 200), vuelve],
                ...[o.activo_id, o.id, x.cobertura_id, x.referencia, u.id],
              ),
          ]
        : []),
      db
        .prepare(
          `UPDATE reclamaciones SET estado = ?1, resultado = ?2, cerrada = ?3,
             cargo_id = CASE WHEN ?4 THEN (SELECT MAX(id) FROM cargos) END WHERE id = ?5`,
        )
        .bind(a, resultado, nowStamp(), vuelve ? 1 : 0, x.id),
      historia,
    ]);
  } else {
    const respuesta = a === 'aceptada' ? optionalText(b.texto, 1000) : text(b.texto, 'qué ha contestado', 1000);
    const importe =
      x.pide === 'abono' && a !== 'rechazada'
        ? (optionalNumber(b.importe, 'Importe', 0.01, x.importe!) ??
          (a === 'aceptada' ? x.importe : fail(400, 'Falta cuánto devuelven')))
        : null;
    await db.batch([
      igual,
      db
        .prepare(
          'UPDATE reclamaciones SET estado = ?, respuesta = ?, respondida = ?, importe_aceptado = ? WHERE id = ?',
        )
        .bind(a, respuesta, nowStamp(), importe, x.id),
      historia,
    ]);
  }
  return reply<'postOrdenesByIdReclamacionesByReclamacionPaso'>(c, { ok: true });
});
