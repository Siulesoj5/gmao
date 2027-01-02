import { guardadoParaImprevistos, imprevistos } from './imprevistos.ts';
import { inversion } from './inversion.ts';
import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe } from '../../../shared/acceso.ts';
import { reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { desviacion, type Partidas, presupuestoPorMeses } from '../domain/coste.ts';
import { cargos, comprometido, faltanDatos } from './cargos.ts';
import { cierres } from './cierres.ts';
import { excesos } from './disponible.ts';
import { facturas } from './facturas.ts';
import { finDeAnio } from './fin-de-anio.ts';
import { gastoDelAnio } from './gasto.ts';
import { costeMaquinas } from './maquinas.ts';
import { saleMal } from './sale-mal.ts';
import { comunes } from './comunes.ts';
import { costeParadas } from './paradas.ts';
import { prevision } from './prevision.ts';
import { reparto } from './reparto.ts';
import { trabajos } from './trabajos.ts';
import { unidades } from './unidades.ts';
import { presupuestos, presupuestosDe, repartoDe, totalPresupuesto } from './presupuestos.ts';

/**
 * Costes de mantenimiento frente al presupuesto: por mes y por máquina, con las partidas de mano de obra, repuestos,
 * otros materiales y servicios externos. Cuentan las órdenes terminadas o cerradas, en el mes en que se terminaron, y los
 * gastos sin orden (cuotas de contratos y otros), en el de su fecha. Lo que vuelve se da aparte, sin restarlo de lo gastado.
 * Se monta en /api/costes.
 */
export const costes = new Hono<AppEnv>();
costes.use('*', conPermiso('costes.ver'));
costes.route('/', cargos);
costes.route('/', cierres);
costes.route('/', comunes);
costes.route('/', excesos);
costes.route('/', facturas);
costes.route('/', finDeAnio);
costes.route('/', imprevistos);
costes.route('/', inversion);
costes.route('/', costeMaquinas);
costes.route('/', costeParadas);
costes.route('/', saleMal);
costes.route('/', presupuestos);
costes.route('/', prevision);
costes.route('/', reparto);
costes.route('/', trabajos);
costes.route('/', unidades);

const r2 = (n: number) => Math.round(n * 100) / 100;

costes.get('/', async (c) => {
  const db = c.env.DB;
  const anio = Number(c.req.query('anio')) || new Date().getUTCFullYear();
  if (anio < 2000 || anio > 2100) fail(400, 'Año no válido');
  const pres = await presupuestosDe(db, orgDe(c.get('user')), anio);
  const porMaquina = new Map(pres.filter((p) => p.activo_id !== null).map((p) => [p.activo_id!, p.importe]));
  const total = totalPresupuesto(pres, (p) => p.importe);

  const meses_pct = await repartoDe(db, orgDe(c.get('user')), anio);
  const porMes = presupuestoPorMeses(total, meses_pct);
  const gasto = await gastoDelAnio(db, c.get('user'), anio);
  const { meses, activos, tipos, general, recuperado, sinMaquina, cuotas, centros } = gasto;
  const nombres = new Map(
    (
      await db.prepare('SELECT codigo, nombre FROM centros_coste').all<{ codigo: string; nombre: string }>()
    ).results.map((x) => [x.codigo, x.nombre]),
  );
  const redondear = <T extends Partidas>(o: T): T => ({
    ...o,
    mano_obra: r2(o.mano_obra),
    repuestos: r2(o.repuestos),
    otros_materiales: r2(o.otros_materiales),
    externo: r2(o.externo),
    total: r2(o.total),
  });
  const real = r2(meses.reduce((s, m) => s + m.total, 0) + gasto.despues);
  const {
    cuotas: faltan,
    trabajos,
    por_aprobar,
  } = await comprometido(...([db, c.get('user'), anio, new Date().toISOString().slice(0, 10)] as const));
  const pendiente = { cuotas: faltan, trabajos, por_aprobar };
  const guardado = total > 0 ? await guardadoParaImprevistos(db, orgDe(c.get('user')), anio) : 0;
  return reply<'getCostes'>(c, {
    guardado,
    anio,
    presupuesto: r2(total),
    presupuesto_inicial: r2(totalPresupuesto(pres, (p) => p.inicial)),
    real,
    cuotas: r2(cuotas),
    recuperado: r2(recuperado),
    por_confirmar: r2(gasto.porConfirmar),
    inversion: r2(gasto.inversion),
    sin_maquina: r2(sinMaquina),
    comprometido: pendiente,
    disponible: total > 0 ? r2(total - real + recuperado - pendiente.cuotas - pendiente.trabajos - guardado) : null,
    faltan_datos: await faltanDatos(c, anio),
    desviacion_pct: desviacion(real, total),
    despues_de_cerrar: gasto.despues,
    cierres: gasto.cierres.map(({ id, mes, total: t, ajuste, motivo, ...x }) => ({
      ...{ id, mes, total: t, ajuste, motivo, creado: x.creado, creado_por: x.creado_por, reabierto: x.reabierto },
      ...{ reabierto_por: x.reabierto_por, reabierto_motivo: x.reabierto_motivo },
    })),
    meses_pct,
    por_mes: meses.map((m, i) => ({ ...redondear(m), presupuesto: porMes[i]! })),
    por_maquina: [...activos.values()]
      .map((a) => ({ ...redondear(a), presupuesto: porMaquina.get(a.activo_id) ?? null }))
      .sort((x, y) => y.total - x.total),
    por_centro: [...centros]
      .map(([codigo, t]) => ({
        codigo,
        nombre: codigo === null ? null : (nombres.get(codigo) ?? codigo),
        total: r2(t),
      }))
      .sort((x, y) => y.total - x.total),
    por_tipo: {
      correctiva: redondear(tipos.correctiva),
      preventiva: redondear(tipos.preventiva),
      mejora: redondear(tipos.mejora),
      general: redondear(general),
    },
  });
});
