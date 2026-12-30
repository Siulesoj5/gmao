import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, filtroActivos, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { optionalId, optionalNumber, optionalText, param } from '../../../shared/http.ts';
import { cargos, cargosVisibles, comprometido, faltanDatos } from './cargos.ts';
import { desviacion, presupuestoMensual, SQL_MANO_OBRA, SQL_REPUESTOS } from '../domain/coste.ts';

/**
 * Costes de mantenimiento frente al presupuesto: por mes y por máquina, con las partidas de mano de obra, repuestos,
 * otros materiales y servicios externos. Cuentan las órdenes terminadas o cerradas, en el mes en que se terminaron, y los
 * gastos sin orden (cuotas de contratos y otros), en el de su fecha. Lo que vuelve se da aparte, sin restarlo de lo gastado.
 * Se monta en /api/costes.
 */
export const costes = new Hono<AppEnv>();
costes.use('*', conPermiso('costes.ver'));
costes.route('/', cargos);

const r2 = (n: number) => Math.round(n * 100) / 100;

costes.get('/', async (c) => {
  const db = c.env.DB;
  const anio = Number(c.req.query('anio')) || new Date().getUTCFullYear();
  if (anio < 2000 || anio > 2100) fail(400, 'Año no válido');
  const { results } = await db
    .prepare(
      `SELECT substr(o.fin, 1, 7) AS mes, o.activo_id, a.codigo, a.nombre, o.tipo,
         ${SQL_MANO_OBRA} AS mano_obra, ${SQL_REPUESTOS} AS repuestos,
         COALESCE(o.coste_materiales, 0) AS materiales, COALESCE(o.coste_externo, 0) AS externo
       FROM ordenes o JOIN activos a ON a.id = o.activo_id
       WHERE o.estado IN ('terminada', 'cerrada') AND substr(o.fin, 1, 4) = ? AND ${filtroActivos(c.get('user'))}`,
    )
    .bind(String(anio))
    .all<{
      mes: string;
      activo_id: number;
      codigo: string;
      nombre: string;
      tipo: 'correctiva' | 'preventiva' | 'mejora';
      mano_obra: number;
      repuestos: number;
      materiales: number;
      externo: number;
    }>();
  const { results: pres } = await db
    .prepare('SELECT activo_id, importe FROM presupuestos WHERE anio = ? AND organizacion_id = ?')
    .bind(anio, orgDe(c.get('user')))
    .all<{ activo_id: number | null; importe: number }>();
  const planta = pres.find((p) => p.activo_id === null)?.importe ?? 0;
  const porMaquina = new Map(pres.filter((p) => p.activo_id !== null).map((p) => [p.activo_id!, p.importe]));
  // Si no hay presupuesto de toda la planta, vale la suma de los de cada máquina.
  const total = planta || [...porMaquina.values()].reduce((s, v) => s + v, 0);

  const vacio = () => ({ mano_obra: 0, repuestos: 0, otros_materiales: 0, externo: 0, total: 0 });
  const meses = Array.from({ length: 12 }, (_, i) => ({
    mes: `${anio}-${String(i + 1).padStart(2, '0')}`,
    ...vacio(),
  }));
  const activos = new Map<number, { activo_id: number; codigo: string; nombre: string } & ReturnType<typeof vacio>>();
  const tipos = { correctiva: vacio(), preventiva: vacio(), mejora: vacio() };
  for (const f of results) {
    const p = {
      mano_obra: f.mano_obra,
      repuestos: f.repuestos,
      otros_materiales: Math.max(0, f.materiales - f.repuestos),
      externo: f.externo,
    };
    const t = p.mano_obra + p.repuestos + p.otros_materiales + p.externo;
    const sumar = (o: ReturnType<typeof vacio>) => {
      o.mano_obra += p.mano_obra;
      o.repuestos += p.repuestos;
      o.otros_materiales += p.otros_materiales;
      o.externo += p.externo;
      o.total += t;
    };
    const m = meses[Number(f.mes.slice(5, 7)) - 1];
    if (m) sumar(m);
    if (!activos.has(f.activo_id))
      activos.set(f.activo_id, { activo_id: f.activo_id, codigo: f.codigo, nombre: f.nombre, ...vacio() });
    sumar(activos.get(f.activo_id)!);
    sumar(tipos[f.tipo]);
  }
  const { results: sueltos } = await db
    .prepare(
      `SELECT substr(x.fecha, 1, 7) AS mes, x.clase, x.partida, x.importe, x.activo_id, a.codigo, a.nombre FROM cargos x
       LEFT JOIN activos a ON a.id = x.activo_id
       WHERE x.anulado IS NULL AND substr(x.fecha, 1, 4) = ? AND ${cargosVisibles(c.get('user'))}`,
    )
    .bind(String(anio))
    .all<{
      mes: string;
      clase: 'gasto' | 'cuota' | 'recuperacion';
      partida: 'materiales' | 'externo';
      importe: number;
      activo_id: number | null;
      codigo: string | null;
      nombre: string | null;
    }>();
  const general = vacio();
  let recuperado = 0;
  let sinMaquina = 0;
  let cuotas = 0;
  for (const f of sueltos) {
    if (f.clase === 'recuperacion') {
      recuperado += f.importe;
      continue;
    }
    const sumar = (o: ReturnType<typeof vacio>) => {
      o[f.partida === 'externo' ? 'externo' : 'otros_materiales'] += f.importe;
      o.total += f.importe;
    };
    sumar(meses[Number(f.mes.slice(5, 7)) - 1]!);
    sumar(general);
    if (f.clase === 'cuota') cuotas += f.importe;
    if (f.activo_id === null) sinMaquina += f.importe;
    else {
      if (!activos.has(f.activo_id))
        activos.set(f.activo_id, { activo_id: f.activo_id, codigo: f.codigo!, nombre: f.nombre!, ...vacio() });
      sumar(activos.get(f.activo_id)!);
    }
  }
  const redondear = <T extends ReturnType<typeof vacio>>(o: T): T => ({
    ...o,
    mano_obra: r2(o.mano_obra),
    repuestos: r2(o.repuestos),
    otros_materiales: r2(o.otros_materiales),
    externo: r2(o.externo),
    total: r2(o.total),
  });
  const real = r2(meses.reduce((s, m) => s + m.total, 0));
  const pendiente = await comprometido(c, anio, new Date().toISOString().slice(0, 10));
  return reply<'getCostes'>(c, {
    anio,
    presupuesto: r2(total),
    real,
    cuotas: r2(cuotas),
    recuperado: r2(recuperado),
    sin_maquina: r2(sinMaquina),
    comprometido: pendiente,
    disponible: total > 0 ? r2(total - real + recuperado - pendiente.cuotas - pendiente.trabajos) : null,
    faltan_datos: await faltanDatos(c, anio),
    desviacion_pct: desviacion(real, total),
    por_mes: meses.map((m) => ({ ...redondear(m), presupuesto: presupuestoMensual(total) })),
    por_maquina: [...activos.values()]
      .map((a) => ({ ...redondear(a), presupuesto: porMaquina.get(a.activo_id) ?? null }))
      .sort((x, y) => y.total - x.total),
    por_tipo: {
      correctiva: redondear(tipos.correctiva),
      preventiva: redondear(tipos.preventiva),
      mejora: redondear(tipos.mejora),
      general: redondear(general),
    },
  });
});

costes.get('/presupuestos', async (c) => {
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
costes.put('/presupuestos', async (c) => {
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
  await db.batch([
    db
      .prepare('DELETE FROM presupuestos WHERE organizacion_id = ? AND anio = ? AND COALESCE(activo_id, 0) = ?')
      .bind(orgDe(u), anio, activo ?? 0),
    db
      .prepare('INSERT INTO presupuestos (anio, activo_id, importe, notas, organizacion_id) VALUES (?, ?, ?, ?, ?)')
      .bind(anio, activo, importe, optionalText(b.notas, 300), orgDe(u)),
  ]);
  return reply<'putCostesPresupuestos'>(c, { ok: true });
});

costes.delete('/presupuestos/:id', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const r = await c.env.DB.prepare('DELETE FROM presupuestos WHERE id = ? AND organizacion_id = ?')
    .bind(param(c), orgDe(c.get('user')))
    .run();
  if (!r.meta.changes) fail(404, 'Ese presupuesto no existe');
  return reply<'deleteCostesPresupuestosById'>(c, { ok: true });
});
