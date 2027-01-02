import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, filtroOrg, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  flag,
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
import { noConformidadesVisibles } from '../../calidad/infra/http.ts';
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
       x.cobertura_id, x.documento, p.nombre AS creado_por, x.anulado, x.anulado_motivo, x.estimado, x.importe_estimado, x.inversion,
       x.de_cargo_id, d.concepto AS de_cargo, x.no_conformidad_id, n.referencia AS no_conformidad,
       COALESCE((SELECT SUM(y.importe) FROM cargos y WHERE y.de_cargo_id = x.id AND y.anulado IS NULL), 0) AS devuelto
     FROM cargos x LEFT JOIN activos a ON a.id = x.activo_id LEFT JOIN usuarios p ON p.id = x.creado_por
     LEFT JOIN cargos d ON d.id = x.de_cargo_id LEFT JOIN no_conformidades n ON n.id = x.no_conformidad_id
     WHERE substr(x.fecha, 1, 4) = ? AND ${cargosVisibles(c.get('user'))} ORDER BY x.fecha DESC, x.id DESC LIMIT 1000`,
  )
    .bind(String(anio))
    .all<
      Omit<OpResponse<'getCostesCargos'>[number], 'estimado' | 'inversion'> & { estimado: number; inversion: number }
    >();
  return reply<'getCostesCargos'>(
    c,
    results.map((x) => ({ ...x, estimado: Boolean(x.estimado), inversion: Boolean(x.inversion) })),
  );
});

/** Lo que ya ha vuelto de un gasto, sin contar lo anulado. */
const DEVUELTO = '(SELECT COALESCE(SUM(importe), 0) FROM cargos WHERE de_cargo_id = ? AND anulado IS NULL)';

const buscarCargo = async (db: D1Database, id: number, u: SessionUser) =>
  (await db
    .prepare(
      `SELECT x.id, x.fecha, x.clase, x.partida, x.concepto, x.importe, x.activo_id, x.orden_id, x.cobertura_id, x.estimado,
         x.anulado, x.no_conformidad_id FROM cargos x WHERE x.id = ? AND ${cargosVisibles(u)}`,
    )
    .bind(id)
    .first<{
      id: number;
      fecha: string;
      clase: 'gasto' | 'cuota' | 'recuperacion';
      partida: 'materiales' | 'externo';
      concepto: string;
      importe: number;
      activo_id: number | null;
      orden_id: number | null;
      cobertura_id: number | null;
      estimado: number;
      anulado: string | null;
      no_conformidad_id: number | null;
    }>()) ?? fail(404, 'Ese gasto no existe');

const noDelFuturo = (v: unknown): string => {
  const fecha = isoDate(v) ?? fail(400, 'Falta la fecha');
  if (fecha > nowStamp().slice(0, 10)) fail(400, 'La fecha no puede ser de un día que no ha llegado');
  return fecha;
};

cargos.post('/cargos', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const b = await readOpBody<'postCostesCargos'>(c);
  const fecha = noDelFuturo(b.fecha);
  const clase = oneOf(b.clase, ['gasto', 'recuperacion'] as const, 'Qué es');
  const estimado = flag(b.estimado, false);
  if (estimado && clase !== 'gasto') fail(400, 'Solo un gasto se apunta con un importe estimado');
  const importe =
    Math.round((optionalNumber(b.importe, 'Importe', 0.01, 100_000_000) ?? fail(400, 'Falta el importe')) * 100) / 100;
  const esInversion = flag(b.inversion, false);
  if (esInversion && clase !== 'gasto') fail(400, 'Solo un gasto puede ser una inversión');
  const de = optionalId(b.de_cargo_id, 'Gasto del que vuelve');
  if (de !== null && clase !== 'recuperacion') fail(400, 'Solo el dinero que vuelve es de otro gasto');
  const origen = de === null ? null : await buscarCargo(db, de, u);
  if (origen) {
    if (origen.clase === 'recuperacion' || origen.anulado) fail(409, 'De eso no puede volver dinero');
    if (fecha < origen.fecha) fail(400, 'El dinero no puede volver antes de haberse gastado');
  }
  const partida = origen?.partida ?? oneOf(b.partida, ['materiales', 'externo'] as const, 'En qué se ha gastado');
  const concepto = text(b.concepto, 'qué es', 200);
  const orden = origen ? origen.orden_id : optionalId(b.orden_id, 'Orden');
  let activo = origen ? origen.activo_id : optionalId(b.activo_id, 'Máquina');
  if (!origen && orden !== null) {
    const o =
      (await db
        .prepare(
          `SELECT o.activo_id FROM ordenes o JOIN activos a ON a.id = o.activo_id WHERE o.id = ? AND ${filtroActivos(u)}`,
        )
        .bind(orden)
        .first<{ activo_id: number }>()) ?? fail(400, 'Esa orden no existe');
    activo = o.activo_id;
  } else if (!origen && activo !== null) {
    if (
      !(await db
        .prepare(`SELECT 1 FROM activos a WHERE a.id = ? AND ${filtroActivos(u)}`)
        .bind(activo)
        .first())
    )
      fail(400, 'Esa máquina no existe');
  } else if (!origen && u.activos) fail(400, 'Elige la máquina');
  if (origen) {
    const vuelto = await db.prepare(`SELECT ${DEVUELTO} AS n`).bind(origen.id).first<{ n: number }>();
    if (vuelto!.n + importe > origen.importe + 0.001) fail(400, 'No puede volver más dinero del que se gastó');
  }
  const nc = origen ? origen.no_conformidad_id : optionalId(b.no_conformidad_id, 'No conformidad');
  if (!origen && nc !== null) {
    const x = await db
      .prepare(
        `SELECT x.estado FROM no_conformidades x LEFT JOIN activos a ON a.id = x.activo_id
         WHERE x.id = ? AND ${noConformidadesVisibles(u)}`,
      )
      .bind(nc)
      .first<{ estado: string }>();
    if (!x) fail(400, 'Esa no conformidad no existe');
    if (x.estado === 'duplicada') fail(409, 'Esa no conformidad está repetida: apúntalo en la que sigue');
  }
  const r = await db.batch([
    // Lo mismo otra vez al guardar: dos personas pueden apuntar el mismo abono a la vez.
    ...(origen
      ? [
          exigir(
            db,
            `(SELECT importe FROM cargos WHERE id = ? AND anulado IS NULL) + 0.001 >= ${DEVUELTO} + ?`,
            ...[origen.id, origen.id, importe],
          ),
        ]
      : []),
    db
      .prepare(
        `INSERT INTO cargos (organizacion_id, fecha, clase, partida, concepto, importe, activo_id, orden_id, documento,
           creado_por, estimado, de_cargo_id, cobertura_id, inversion, no_conformidad_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        ...[orgDe(u), fecha, clase, partida, concepto, importe, activo, orden],
        ...[optionalText(b.documento, 80), u.id, estimado, de, origen?.cobertura_id ?? null, esInversion, nc],
      ),
  ]);
  const id = r.at(-1)!.meta.last_row_id;
  await auditar(c, { accion: 'cargos.crear', modulo: 'costes', objeto: `cargo:${id}`, detalle: concepto }).run();
  return reply<'postCostesCargos'>(c, { id }, 201);
});

/**
 * Ha llegado la factura de un gasto estimado. Se queda con lo que dice la factura y se recuerda lo estimado. Si su mes
 * está cerrado, la diferencia cuenta en el primer mes abierto (ver conCierres).
 */
cargos.post('/cargos/:id/factura', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const x = await buscarCargo(db, param(c), u);
  const b = await readOpBody<'postCostesCargosByIdFactura'>(c);
  if (x.anulado) fail(409, 'Ese gasto está anulado');
  if (!x.estimado) fail(409, 'Ese gasto ya tiene su importe definitivo');
  const importe =
    Math.round((optionalNumber(b.importe, 'Importe', 0.01, 100_000_000) ?? fail(400, 'Falta el importe')) * 100) / 100;
  const documento = text(b.documento, 'el número de la factura', 80);
  const vuelto = await db.prepare(`SELECT ${DEVUELTO} AS n`).bind(x.id).first<{ n: number }>();
  if (vuelto!.n > importe + 0.001) fail(409, 'Ha vuelto más dinero del que dice la factura. Anula antes ese abono');
  await db.batch([
    exigir(
      db,
      `EXISTS (SELECT 1 FROM cargos WHERE id = ? AND estimado = 1 AND anulado IS NULL) AND ${DEVUELTO} <= ? + 0.001`,
      ...[x.id, x.id, importe],
    ),
    db
      .prepare(
        `UPDATE cargos SET importe_estimado = importe, importe = ?, documento = ?, estimado = 0, confirmado = ?,
           confirmado_por = ? WHERE id = ?`,
      )
      .bind(importe, documento, nowStamp(), u.id, x.id),
    auditar(c, { accion: 'cargos.factura', modulo: 'costes', objeto: `cargo:${x.id}`, detalle: x.concepto }),
  ]);
  return reply<'postCostesCargosByIdFactura'>(c, { ok: true });
});

/** Un gasto no se borra ni se cambia: se anula diciendo por qué, y si hace falta se apunta otro. */
cargos.post('/cargos/:id/anular', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const x = await buscarCargo(db, param(c), u);
  if (x.anulado) fail(409, 'Ya está anulado');
  const { motivo: m } = await readOpBody<'postCostesCargosByIdAnular'>(c);
  const motivo = text(m, 'el motivo', 300);
  const CON_ABONOS = 'EXISTS (SELECT 1 FROM cargos WHERE de_cargo_id = ? AND anulado IS NULL)';
  if ((await db.prepare(`SELECT ${CON_ABONOS} AS hay`).bind(x.id).first<{ hay: number }>())!.hay)
    fail(409, 'De este gasto ha vuelto dinero. Anula antes ese abono');
  await db.batch([
    exigir(db, `(SELECT anulado FROM cargos WHERE id = ?) IS NULL AND NOT ${CON_ABONOS}`, x.id, x.id),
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
): Promise<{
  cuotas: number;
  trabajos: number;
  por_aprobar: number;
  porMaquina: Map<number, number>;
  porTipo: Record<'correctiva' | 'preventiva' | 'mejora', number>;
}> {
  const porTipo = { correctiva: 0, preventiva: 0, mejora: 0 };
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
        `SELECT o.activo_id, o.tipo, o.ejecucion, o.presupuesto_externo, o.gasto_aprobado FROM ordenes o
           JOIN activos a ON a.id = o.activo_id
         WHERE o.estado IN ('pendiente', 'asignada', 'en_curso', 'en_espera') AND o.ejecucion <> 'interna'
           AND o.presupuesto_externo > 0 AND o.gasto_rechazado IS NULL AND o.id <> ? AND ${filtroActivos(u)}`,
      )
      .bind(salvo)
      .all<{
        activo_id: number;
        tipo: keyof typeof porTipo;
        ejecucion: 'externa' | 'mixta';
        presupuesto_externo: number;
        gasto_aprobado: string | null;
      }>();
    for (const o of results) {
      if (faltaAprobarGasto(o, umbral)) por_aprobar += o.presupuesto_externo;
      else {
        trabajos += o.presupuesto_externo;
        porTipo[o.tipo] += o.presupuesto_externo;
        sumar(o.activo_id, o.presupuesto_externo);
      }
    }
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return { cuotas: r2(cuotas), trabajos: r2(trabajos), por_aprobar: r2(por_aprobar), porMaquina, porTipo };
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
         o.factura_pendiente = 1 OR (o.ejecucion <> 'interna' AND o.coste_externo IS NULL
           AND COALESCE(o.cobertura_alcance, '') <> 'total') AS sin_factura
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
