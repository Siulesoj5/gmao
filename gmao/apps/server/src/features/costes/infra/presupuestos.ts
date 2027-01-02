import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { optionalId, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';

/**
 * El presupuesto de cada año, del taller o de una máquina. Hasta que se aprueba se cambia sin más; después, cada cambio
 * se explica y queda apuntado, y se sabe cuál era el inicial. Se monta en /api/costes.
 */
export const presupuestos = new Hono<AppEnv>();

export interface Linea {
  activo_id: number | null;
  importe: number;
  /** El que tenía al aprobarlo. */
  inicial: number;
}

export async function presupuestosDe(db: D1Database, org: number, anio: number): Promise<Linea[]> {
  const [lineas, cambios] = await db.batch<{ activo_id: number | null; importe: number }>([
    db.prepare('SELECT activo_id, importe FROM presupuestos WHERE anio = ? AND organizacion_id = ?').bind(anio, org),
    db
      .prepare(
        `SELECT activo_id, SUM(despues - antes) AS importe FROM presupuesto_cambios
         WHERE organizacion_id = ? AND anio = ? GROUP BY activo_id`,
      )
      .bind(org, anio),
  ]);
  const suma = new Map(cambios!.results.map((x) => [x.activo_id, x.importe]));
  return lineas!.results.map((l) => ({ ...l, inicial: l.importe - (suma.get(l.activo_id) ?? 0) }));
}

/** El del taller o, si no se ha puesto, la suma de los de cada máquina. */
export function totalPresupuesto(lineas: readonly Linea[], de: (l: Linea) => number): number {
  const taller = lineas.find((l) => l.activo_id === null);
  return (taller ? de(taller) : 0) || lineas.filter((l) => l.activo_id !== null).reduce((s, l) => s + de(l), 0);
}

/** Qué % del año toca cada mes, o null si es a partes iguales. */
export async function repartoDe(db: D1Database, org: number, anio: number): Promise<number[] | null> {
  const { results } = await db
    .prepare('SELECT pct FROM presupuesto_meses WHERE organizacion_id = ? AND anio = ? ORDER BY mes')
    .bind(org, anio)
    .all<{ pct: number }>();
  return results.length === 12 ? results.map((x) => x.pct) : null;
}

export const leerAnio = (v: unknown) => optionalNumber(v, 'Año', 2000, 2100) ?? fail(400, 'Falta el año');
export const aprobado = async (db: D1Database, org: number, anio: number) =>
  Boolean(
    await db
      .prepare('SELECT 1 FROM presupuesto_aprobaciones WHERE organizacion_id = ? AND anio = ?')
      .bind(org, anio)
      .first(),
  );
const IMPORTE = `COALESCE((SELECT importe FROM presupuestos WHERE organizacion_id = ? AND anio = ?
  AND COALESCE(activo_id, 0) = ?), 0)`;
export const importeDe = async (db: D1Database, org: number, anio: number, activo: number | null) =>
  (await db
    .prepare(`SELECT ${IMPORTE} AS importe`)
    .bind(org, anio, activo ?? 0)
    .first<{ importe: number }>())!.importe;

/** El cambio de un presupuesto ya aprobado. Falla si entre tanto lo ha cambiado otra persona. */
const sentenciasCambio = (
  db: D1Database,
  x: {
    org: number;
    anio: number;
    activo: number | null;
    antes: number;
    despues: number;
    motivo: string;
    quien: number;
  },
  traspaso = 0,
) => [
  exigir(db, `${IMPORTE} = ?`, x.org, x.anio, x.activo ?? 0, x.antes),
  db
    .prepare(
      `INSERT INTO presupuesto_cambios (organizacion_id, anio, activo_id, antes, despues, motivo, traspaso, creado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(x.org, x.anio, x.activo, x.antes, x.despues, x.motivo, traspaso, x.quien),
];

presupuestos.get('/presupuestos', async (c) => {
  const anio = Number(c.req.query('anio')) || new Date().getUTCFullYear();
  const { results } = await c.env.DB.prepare(
    `SELECT p.id, p.anio, p.activo_id, a.codigo AS activo_codigo, p.importe, p.notas FROM presupuestos p
     LEFT JOIN activos a ON a.id = p.activo_id WHERE p.anio = ? AND p.organizacion_id = ?
     ORDER BY p.activo_id IS NOT NULL, a.codigo`,
  )
    .bind(anio, orgDe(c.get('user')))
    .all<{
      id: number;
      anio: number;
      activo_id: number | null;
      activo_codigo: string | null;
      importe: number;
      notas: string;
    }>();
  return reply<'getCostesPresupuestos'>(c, results);
});

/** Pone el presupuesto de un año (de toda la planta o de una máquina). Si ya había uno, lo cambia. */
presupuestos.put('/presupuestos', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const b = await readOpBody<'putCostesPresupuestos'>(c);
  const anio = optionalNumber(b.anio, 'Año', 2000, 2100) ?? fail(400, 'Falta el año');
  const activo = optionalId(b.activo_id, 'Máquina');
  const u = c.get('user');
  if (
    activo !== null &&
    !(await db
      .prepare(`SELECT 1 FROM activos a WHERE a.id = ? AND ${filtroActivos(u)}`)
      .bind(activo)
      .first())
  )
    fail(400, 'Esa máquina no existe');
  const importe = optionalNumber(b.importe, 'Importe', 0, 1e10) ?? fail(400, 'Falta el importe');
  const org = orgDe(u);
  const antes = await importeDe(db, org, anio, activo);
  const explicar = antes !== importe && (await aprobado(db, org, anio));
  if (explicar && !optionalText(b.motivo, 300)) fail(400, 'El presupuesto ya está aprobado: di por qué se cambia');
  await db.batch([
    ...(explicar
      ? sentenciasCambio(db, {
          ...{ org, anio, activo, antes, despues: importe, motivo: optionalText(b.motivo, 300), quien: u.id },
        })
      : []),
    db
      .prepare('DELETE FROM presupuestos WHERE organizacion_id = ? AND anio = ? AND COALESCE(activo_id, 0) = ?')
      .bind(orgDe(u), anio, activo ?? 0),
    db
      .prepare('INSERT INTO presupuestos (anio, activo_id, importe, notas, organizacion_id) VALUES (?, ?, ?, ?, ?)')
      .bind(anio, activo, importe, optionalText(b.notas, 300), orgDe(u)),
  ]);
  return reply<'putCostesPresupuestos'>(c, { ok: true });
});

presupuestos.delete('/presupuestos/:id', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const x =
    (await db
      .prepare('SELECT id, anio FROM presupuestos WHERE id = ? AND organizacion_id = ?')
      .bind(param(c), org)
      .first<{ id: number; anio: number }>()) ?? fail(404, 'Ese presupuesto no existe');
  if (await aprobado(db, org, x.anio)) fail(409, 'El presupuesto ya está aprobado: ponlo a cero diciendo por qué');
  await db.prepare('DELETE FROM presupuestos WHERE id = ?').bind(x.id).run();
  return reply<'deleteCostesPresupuestosById'>(c, { ok: true });
});

/** Cómo se reparte el año por meses. Sin meses, vuelve a ser a partes iguales. El total no cambia. */
presupuestos.put('/presupuestos/meses', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const b = await readOpBody<'putCostesPresupuestosMeses'>(c);
  const anio = leerAnio(b.anio);
  const meses = Array.isArray(b.meses) ? b.meses : null;
  if (meses) {
    if (meses.length !== 12 || !meses.every((x) => typeof x === 'number' && x >= 0 && x <= 100))
      fail(400, 'Hacen falta los doce meses, cada uno de 0 a 100');
    if (Math.abs(meses.reduce((s, x) => s + x, 0) - 100) > 0.05) fail(400, 'Los doce meses tienen que sumar 100 %');
  }
  const motivo = optionalText(b.motivo, 300);
  if (!motivo && (await aprobado(db, org, anio)))
    fail(400, 'El presupuesto ya está aprobado: di por qué se cambia el reparto');
  await db.batch([
    db.prepare('DELETE FROM presupuesto_meses WHERE organizacion_id = ? AND anio = ?').bind(org, anio),
    ...(meses
      ? [
          db
            .prepare(
              `INSERT INTO presupuesto_meses (organizacion_id, anio, mes, pct)
               SELECT ?, ?, key + 1, value FROM json_each(?)`,
            )
            .bind(org, anio, JSON.stringify(meses)),
        ]
      : []),
    auditar(c, {
      ...{ accion: 'costes.presupuesto_meses', modulo: 'costes', objeto: `presupuesto:${anio}` },
      detalle: meses ? `${anio}: ${meses.map((x) => `${x} %`).join(', ')}` : `${anio}: a partes iguales`,
      motivo,
    }),
  ]);
  return reply<'putCostesPresupuestosMeses'>(c, { ok: true });
});

/** Si está aprobado, cuánto era al aprobarlo y qué ha cambiado desde entonces. */
presupuestos.get('/presupuestos/aprobacion', async (c) => {
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const anio = leerAnio(c.req.query('anio'));
  const [a, { results: cambios }, lineas] = await Promise.all([
    db
      .prepare(
        `SELECT x.creado, p.nombre AS creado_por FROM presupuesto_aprobaciones x
         LEFT JOIN usuarios p ON p.id = x.creado_por WHERE x.organizacion_id = ? AND x.anio = ?`,
      )
      .bind(org, anio)
      .first<{ creado: string; creado_por: string | null }>(),
    db
      .prepare(
        `SELECT x.id, a.codigo AS activo_codigo, a.nombre AS activo_nombre, x.antes, x.despues, x.motivo, x.traspaso,
           x.creado, p.nombre AS creado_por
         FROM presupuesto_cambios x LEFT JOIN activos a ON a.id = x.activo_id LEFT JOIN usuarios p ON p.id = x.creado_por
         WHERE x.organizacion_id = ? AND x.anio = ? ORDER BY x.id DESC`,
      )
      .bind(org, anio)
      .all<OpResponse<'getCostesPresupuestosAprobacion'>['cambios'][number]>(),
    presupuestosDe(db, org, anio),
  ]);
  return reply<'getCostesPresupuestosAprobacion'>(c, {
    aprobado: a?.creado ?? null,
    aprobado_por: a?.creado_por ?? null,
    inicial: totalPresupuesto(lineas, (l) => l.inicial),
    vigente: totalPresupuesto(lineas, (l) => l.importe),
    cambios,
  });
});

presupuestos.post('/presupuestos/aprobar', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const anio = leerAnio((await readOpBody<'postCostesPresupuestosAprobar'>(c)).anio);
  if (await aprobado(db, org, anio)) fail(409, 'Ese presupuesto ya está aprobado');
  if (!totalPresupuesto(await presupuestosDe(db, org, anio), (l) => l.importe))
    fail(409, 'Antes hay que poner el presupuesto');
  await db.batch([
    db
      .prepare('INSERT INTO presupuesto_aprobaciones (organizacion_id, anio, creado_por) VALUES (?, ?, ?)')
      .bind(org, anio, u.id),
    auditar(c, {
      ...{ organizacion_id: org, accion: 'costes.aprobar_presupuesto', modulo: 'costes' },
      ...{ objeto: `presupuesto:${anio}`, detalle: String(anio) },
    }),
  ]);
  return reply<'postCostesPresupuestosAprobar'>(c, { ok: true });
});

/** Pasa dinero del presupuesto de una máquina al de otra. El total no cambia. */
presupuestos.post('/presupuestos/traspaso', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postCostesPresupuestosTraspaso'>(c);
  const anio = leerAnio(b.anio);
  const de = optionalId(b.de, 'De qué máquina') ?? fail(400, 'Elige de qué máquina sale');
  const a = optionalId(b.a, 'A qué máquina') ?? fail(400, 'Elige a qué máquina va');
  if (de === a) fail(400, 'Tienen que ser dos máquinas distintas');
  const importe = optionalNumber(b.importe, 'Importe', 0.01, 1e10) ?? fail(400, 'Falta el importe');
  const motivo = text(b.motivo, 'por qué', 300);
  const { results } = await db
    .prepare(`SELECT a.id FROM activos a WHERE a.id IN (?, ?) AND ${filtroActivos(u)}`)
    .bind(de, a)
    .all();
  if (results.length < 2) fail(400, 'Esa máquina no existe');
  if (!(await aprobado(db, org, anio))) fail(409, 'Mientras no está aprobado, cambia los importes directamente');
  const [antesDe, antesA] = await Promise.all([importeDe(db, org, anio, de), importeDe(db, org, anio, a)]);
  if (antesDe < importe) fail(400, 'Esa máquina no tiene tanto presupuesto');
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const comun = { org, anio, motivo, quien: u.id };
  await db.batch([
    ...sentenciasCambio(db, { ...comun, activo: de, antes: antesDe, despues: r2(antesDe - importe) }, 1),
    ...sentenciasCambio(db, { ...comun, activo: a, antes: antesA, despues: r2(antesA + importe) }, 1),
    db
      .prepare('UPDATE presupuestos SET importe = ? WHERE organizacion_id = ? AND anio = ? AND activo_id = ?')
      .bind(r2(antesDe - importe), org, anio, de),
    db
      .prepare(
        `INSERT INTO presupuestos (organizacion_id, anio, activo_id, importe) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT (organizacion_id, anio, COALESCE(activo_id, 0)) DO UPDATE SET importe = excluded.importe`,
      )
      .bind(org, anio, a, r2(antesA + importe)),
  ]);
  return reply<'postCostesPresupuestosTraspaso'>(c, { ok: true });
});

/** Deja un presupuesto en otro importe. Si el del año ya está aprobado, queda apuntado el cambio con su motivo. */
export async function sentenciasPonerPresupuesto(
  db: D1Database,
  x: { org: number; anio: number; activo: number | null; suma: number; motivo: string; quien: number },
): Promise<D1PreparedStatement[]> {
  const antes = await importeDe(db, x.org, x.anio, x.activo);
  const despues = Math.round((antes + x.suma) * 100) / 100;
  return [
    ...((await aprobado(db, x.org, x.anio))
      ? sentenciasCambio(db, { ...x, antes, despues })
      : [exigir(db, `${IMPORTE} = ?`, x.org, x.anio, x.activo ?? 0, antes)]),
    db
      .prepare(
        `INSERT INTO presupuestos (organizacion_id, anio, activo_id, importe) VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT (organizacion_id, anio, COALESCE(activo_id, 0)) DO UPDATE SET importe = excluded.importe`,
      )
      .bind(x.org, x.anio, x.activo, despues),
  ];
}
