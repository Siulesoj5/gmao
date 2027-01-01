import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, filtroOrg, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  isoDate,
  nowStamp,
  oneOf,
  optionalId,
  optionalNumber,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { ajustesDe } from '../../organizaciones/infra/ajustes.ts';
import { faltaAprobarGasto } from '../../ordenes/domain/externos.ts';
import { type Cuota, diasDeCuota, repartir } from '../domain/cuotas.ts';

/** Los gastos que no salen de una orden: cuotas, facturas sueltas y dinero que vuelve. Se monta en /api/costes. */
export const cargos = new Hono<AppEnv>();

/** Los de su organización; quien solo ve algunas máquinas, los de esas. `x` es el cargo. */
export const cargosVisibles = (u: SessionUser): string =>
  `${filtroOrg(u, 'x')}${
    u.activos ? ` AND x.activo_id IN (SELECT a.id FROM activos a WHERE ${filtroActivos(u)})` : ''
  }`;

cargos.get('/cargos', async (c) => {
  const anio = Number(c.req.query('anio')) || new Date().getUTCFullYear();
  const { results } = await c.env.DB.prepare(
    `SELECT x.id, x.fecha, x.clase, x.partida, x.concepto, x.importe, x.activo_id, a.codigo AS activo_codigo, x.orden_id,
       x.cobertura_id, x.documento, p.nombre AS creado_por, x.anulado, x.anulado_motivo
     FROM cargos x LEFT JOIN activos a ON a.id = x.activo_id LEFT JOIN usuarios p ON p.id = x.creado_por
     WHERE substr(x.fecha, 1, 4) = ? AND ${cargosVisibles(c.get('user'))} ORDER BY x.fecha DESC, x.id DESC LIMIT 1000`,
  )
    .bind(String(anio))
    .all<OpResponse<'getCostesCargos'>[number]>();
  return reply<'getCostesCargos'>(c, results);
});

cargos.post('/cargos', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postCostesCargos'>(c);
  const fecha = isoDate(b.fecha) ?? fail(400, 'Falta la fecha');
  if (fecha > nowStamp().slice(0, 10)) fail(400, 'La fecha no puede ser de un día que no ha llegado');
  const clase = oneOf(b.clase, ['gasto', 'recuperacion'] as const, 'Qué es');
  const partida = oneOf(b.partida, ['materiales', 'externo'] as const, 'En qué se ha gastado');
  const concepto = text(b.concepto, 'qué es', 200);
  const importe = optionalNumber(b.importe, 'Importe', 0.01, 100_000_000) ?? fail(400, 'Falta el importe');
  const orden = optionalId(b.orden_id, 'Orden');
  let activo = optionalId(b.activo_id, 'Máquina');
  if (orden !== null) {
    const o =
      (await db
        .prepare(
          `SELECT o.activo_id FROM ordenes o JOIN activos a ON a.id = o.activo_id WHERE o.id = ? AND ${filtroActivos(u)}`,
        )
        .bind(orden)
        .first<{ activo_id: number }>()) ?? fail(400, 'Esa orden no existe');
    activo = o.activo_id;
  } else if (activo !== null) {
    if (
      !(await db
        .prepare(`SELECT 1 FROM activos a WHERE a.id = ? AND ${filtroActivos(u)}`)
        .bind(activo)
        .first())
    )
      fail(400, 'Esa máquina no existe');
  } else if (u.activos) fail(400, 'Elige la máquina');
  const r = await db
    .prepare(
      `INSERT INTO cargos (organizacion_id, fecha, clase, partida, concepto, importe, activo_id, orden_id, documento,
         creado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      ...[orgDe(u), fecha, clase, partida, concepto, Math.round(importe * 100) / 100, activo, orden],
      ...[optionalText(b.documento, 80), u.id],
    )
    .run();
  const id = r.meta.last_row_id;
  await auditar(c, { accion: 'cargos.crear', modulo: 'costes', objeto: `cargo:${id}`, detalle: concepto }).run();
  return reply<'postCostesCargos'>(c, { id }, 201);
});

/** Un gasto no se borra ni se cambia: se anula diciendo por qué, y si hace falta se apunta otro. */
cargos.post('/cargos/:id/anular', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const x =
    (await db
      .prepare(`SELECT x.id, x.concepto, x.anulado FROM cargos x WHERE x.id = ? AND ${cargosVisibles(u)}`)
      .bind(param(c))
      .first<{ id: number; concepto: string; anulado: string | null }>()) ?? fail(404, 'Ese gasto no existe');
  if (x.anulado) fail(409, 'Ya está anulado');
  const { motivo: m } = await readOpBody<'postCostesCargosByIdAnular'>(c);
  const motivo = text(m, 'el motivo', 300);
  await db.batch([
    exigir(db, '(SELECT anulado FROM cargos WHERE id = ?) IS NULL', x.id),
    db
      .prepare('UPDATE cargos SET anulado = ?, anulado_por = ?, anulado_motivo = ? WHERE id = ?')
      .bind(nowStamp(), u.id, motivo, x.id),
  ]);
  await auditar(c, {
    ...{ accion: 'cargos.anular', modulo: 'costes', objeto: `cargo:${x.id}`, detalle: x.concepto, motivo },
  }).run();
  return reply<'postCostesCargosByIdAnular'>(c, { ok: true });
});

type Contrato = Cuota & { id: number; titulo: string; organizacion_id: number; creado: string };

const CONTRATOS = `SELECT x.id, x.titulo, x.organizacion_id, x.creado, x.estado, x.desde, x.hasta, x.renueva_meses,
  x.preaviso_dias, x.max_intervenciones, x.cuota, x.cuota_cada FROM coberturas x
  WHERE x.estado = 'vigente' AND x.cuota > 0 AND x.cuota_cada IS NOT NULL`;

/**
 * Apunta como gasto las cuotas que ya han llegado, repartidas entre las máquinas del contrato. De un contrato que se
 * escribe tarde se recuperan las del año en que se escribió, no las de antes. Se puede repetir: cada día de cuota entra
 * una sola vez, también si luego se anuló.
 */
export async function apuntarCuotas(db: D1Database, hoy: string): Promise<number> {
  const { results: contratos } = await db
    .prepare(
      `${CONTRATOS} AND x.organizacion_id IN (SELECT id FROM organizaciones WHERE estado IN ('prueba', 'activa'))`,
    )
    .all<Contrato>();
  let hechas = 0;
  for (const x of contratos) {
    const dias = diasDeCuota(x, `${x.creado.slice(0, 4)}-01-01`, hoy);
    if (!dias.length) continue;
    const { results: ya } = await db
      .prepare(`SELECT DISTINCT fecha FROM cargos WHERE cobertura_id = ? AND clase = 'cuota'`)
      .bind(x.id)
      .all<{ fecha: string }>();
    const faltan = dias.filter((d) => !ya.some((y) => y.fecha === d));
    if (!faltan.length) continue;
    const { results: maquinas } = await db
      .prepare('SELECT activo_id FROM cobertura_activos WHERE cobertura_id = ? ORDER BY activo_id')
      .bind(x.id)
      .all<{ activo_id: number }>();
    const partes = repartir(x.cuota, Math.max(1, maquinas.length)).map((importe, i) => ({
      importe,
      activo: maquinas[i]?.activo_id ?? null,
    }));
    for (const fecha of faltan) {
      // Todas las máquinas de una cuota entran en la misma sentencia: o están todas o ninguna.
      const r = await db
        .prepare(
          `INSERT INTO cargos (organizacion_id, fecha, clase, partida, concepto, importe, activo_id, cobertura_id)
           SELECT ?1, ?2, 'cuota', 'externo', ?3, json_extract(value, '$.importe'), json_extract(value, '$.activo'), ?4
           FROM json_each(?5)
           WHERE NOT EXISTS (SELECT 1 FROM cargos WHERE cobertura_id = ?4 AND fecha = ?2 AND clase = 'cuota')`,
        )
        .bind(x.organizacion_id, fecha, `Cuota de «${x.titulo}»`.slice(0, 200), x.id, JSON.stringify(partes))
        .run();
      if (r.meta.changes) hechas++;
    }
  }
  return hechas;
}

/**
 * Lo que ya se ha decidido gastar ese año y todavía no se ha gastado: las cuotas que quedan y, en el año en curso, los
 * trabajos de proveedores sin terminar con el presupuesto aprobado o que no necesitan aprobación. Los que esperan
 * aprobación van aparte. `salvo` es una orden que no se cuenta.
 */
export async function comprometido(
  db: D1Database,
  u: SessionUser,
  anio: number,
  hoy: string,
  salvo = 0,
): Promise<{ cuotas: number; trabajos: number; por_aprobar: number; porMaquina: Map<number, number> }> {
  const porMaquina = new Map<number, number>();
  const sumar = (activo: number, n: number) => porMaquina.set(activo, (porMaquina.get(activo) ?? 0) + n);
  let cuotas = 0;
  const fin = `${anio}-12-31`;
  if (hoy < fin) {
    const { results } = await db.prepare(`${CONTRATOS} AND ${filtroOrg(u, 'x')}`).all<Contrato>();
    const { results: suyas } = await db
      .prepare(
        `SELECT ca.cobertura_id AS id, ca.activo_id, ${filtroActivos(u)} AS ve FROM coberturas x
         JOIN cobertura_activos ca ON ca.cobertura_id = x.id JOIN activos a ON a.id = ca.activo_id
         WHERE ${filtroOrg(u, 'x')}`,
      )
      .all<{ id: number; activo_id: number; ve: number }>();
    for (const x of results) {
      const falta = diasDeCuota(x, `${anio}-01-01`, fin).filter((d) => d > hoy).length * x.cuota;
      const maquinas = suyas.filter((s) => s.id === x.id);
      for (const m of maquinas) {
        if (!m.ve) continue;
        cuotas += falta / maquinas.length;
        sumar(m.activo_id, falta / maquinas.length);
      }
    }
  }
  let trabajos = 0;
  let por_aprobar = 0;
  if (hoy.startsWith(String(anio))) {
    const umbral = Number((await ajustesDe(db, orgDe(u))).umbral_aprobacion_gasto) || 0;
    const { results } = await db
      .prepare(
        `SELECT o.activo_id, o.ejecucion, o.presupuesto_externo, o.gasto_aprobado FROM ordenes o
           JOIN activos a ON a.id = o.activo_id
         WHERE o.estado IN ('pendiente', 'asignada', 'en_curso', 'en_espera') AND o.ejecucion <> 'interna'
           AND o.presupuesto_externo > 0 AND o.gasto_rechazado IS NULL AND o.id <> ? AND ${filtroActivos(u)}`,
      )
      .bind(salvo)
      .all<{
        activo_id: number;
        ejecucion: 'externa' | 'mixta';
        presupuesto_externo: number;
        gasto_aprobado: string | null;
      }>();
    for (const o of results) {
      if (faltaAprobarGasto(o, umbral)) por_aprobar += o.presupuesto_externo;
      else {
        trabajos += o.presupuesto_externo;
        sumar(o.activo_id, o.presupuesto_externo);
      }
    }
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return { cuotas: r2(cuotas), trabajos: r2(trabajos), por_aprobar: r2(por_aprobar), porMaquina };
}

/** Las órdenes terminadas ese año a las que les falta algún dato, así que cuestan más de lo que parece. */
export async function faltanDatos(c: Context<AppEnv>, anio: number): Promise<OpResponse<'getCostes'>['faltan_datos']> {
  const { results } = await c.env.DB.prepare(
    `SELECT * FROM (
       SELECT o.id, o.titulo, a.codigo AS activo_codigo, o.fin,
         CASE WHEN EXISTS (SELECT 1 FROM orden_partes p WHERE p.orden_id = o.id)
           THEN EXISTS (SELECT 1 FROM orden_partes p JOIN usuarios q ON q.id = p.usuario_id
             WHERE p.orden_id = o.id AND COALESCE(p.coste_hora, q.coste_hora, 0) = 0)
           ELSE COALESCE(o.horas_trabajo, 0) > 0 AND COALESCE(o.coste_hora,
             (SELECT q.coste_hora FROM usuarios q WHERE q.id = o.asignado_id), 0) = 0 END AS sin_tarifa,
         o.ejecucion <> 'interna' AND o.coste_externo IS NULL AND COALESCE(o.cobertura_alcance, '') <> 'total'
           AS sin_factura
       FROM ordenes o JOIN activos a ON a.id = o.activo_id
       WHERE o.estado IN ('terminada', 'cerrada') AND substr(o.fin, 1, 4) = ? AND ${filtroActivos(c.get('user'))})
     WHERE sin_tarifa OR sin_factura ORDER BY fin DESC LIMIT 100`,
  )
    .bind(String(anio))
    .all<{ id: number; titulo: string; activo_codigo: string; fin: string; sin_tarifa: number; sin_factura: number }>();
  return results.map(({ id, titulo, activo_codigo, fin, sin_tarifa, sin_factura }) => ({
    ...{
      id,
      titulo,
      activo_codigo,
      mes: fin.slice(0, 7),
      sin_tarifa: Boolean(sin_tarifa),
      sin_factura: Boolean(sin_factura),
    },
  }));
}
