import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe } from '../../../shared/acceso.ts';
import { type OpResponse, reply } from '../../../shared/contract.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { preventivoHastaFin } from '../../preventivo/infra/coste-previsto.ts';
import { faltaDeLoHabitual, parteDelAnio } from '../domain/fin-de-anio.ts';
import { ANIOS, media, suma } from '../domain/prevision.ts';
import { comprometido } from './cargos.ts';
import { gastoDelAnio } from './gasto.ts';
import { presupuestosDe, totalPresupuesto } from './presupuestos.ts';

/**
 * Con cuánto se acabará el año (ADR 0212): lo gastado, lo que ya está decidido y lo que se calcula que falta, cada cosa
 * por separado. No guarda nada. Se monta en /api/costes.
 */
export const finDeAnio = new Hono<AppEnv>();
const r2 = (n: number) => Math.round(n * 100) / 100;

export async function cuentaDelAnio(
  db: D1Database,
  u: SessionUser,
  hoy: string,
): Promise<OpResponse<'getCostesFinDeAnio'>> {
  const anio = Number(hoy.slice(0, 4));
  const [este, pasados, pendiente, planes, pres] = await Promise.all([
    gastoDelAnio(db, u, anio),
    Promise.all(Array.from({ length: ANIOS }, (_, i) => gastoDelAnio(db, u, anio - 1 - i))),
    comprometido(db, u, anio, hoy),
    preventivoHastaFin(db, u, hoy),
    presupuestosDe(db, orgDe(u), anio),
  ]);
  // Un año sin ningún gasto es que todavía no se usaba el programa.
  const conGasto = pasados
    .map((p, i) => ({ anio: anio - 1 - i, h: p.habitual }))
    .filter(({ h }) => Object.values(h).some((x) => suma(x) > 0));
  const parte = parteDelAnio(hoy);
  const falta = (k: 'correctiva' | 'mejora' | 'general', encargado: number) =>
    faltaDeLoHabitual({
      ...{ gastado: suma(este.habitual[k]), parte, encargado },
      media: conGasto.length ? suma(media(conGasto.map((x) => x.h[k]))) : null,
    });
  const [averias, mejoras, otros] = [
    falta('correctiva', pendiente.porTipo.correctiva),
    falta('mejora', pendiente.porTipo.mejora),
    falta('general', 0),
  ];
  const gastado = r2(este.meses.reduce((s, m) => s + m.total, 0) + este.despues - este.recuperado);
  const total =
    averias === null || mejoras === null || otros === null
      ? null
      : r2(gastado + pendiente.cuotas + pendiente.trabajos + planes.total + averias + mejoras + otros);
  const presupuesto = totalPresupuesto(pres, (l) => l.importe);
  return {
    ...{ hoy, anio, gastado, cuotas: pendiente.cuotas, encargos: pendiente.trabajos, preventivo: planes.total },
    ...{ averias, mejoras, otros, total, por_aprobar: pendiente.por_aprobar },
    presupuesto: presupuesto || null,
    mirados: conGasto.map((x) => x.anio).reverse(),
    ...{ sin_precio: planes.sin_precio, sin_fecha: planes.sin_fecha },
  };
}

finDeAnio.get('/fin-de-anio', async (c) =>
  reply<'getCostesFinDeAnio'>(c, await cuentaDelAnio(c.env.DB, c.get('user'), new Date().toISOString().slice(0, 10))),
);
