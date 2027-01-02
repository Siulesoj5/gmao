import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { ajustesDe } from '../../organizaciones/infra/ajustes.ts';
import { cabe } from '../domain/disponible.ts';
import { comprometido } from './cargos.ts';
import { gastoDelAnio } from './gasto.ts';
import { guardadoParaImprevistos } from './imprevistos.ts';
import { presupuestosDe, totalPresupuesto } from './presupuestos.ts';

/**
 * Lo que queda libre para encargar un trabajo, en el taller y en su máquina si tiene presupuesto propio. Se mira la
 * organización entera, aunque quien pregunta solo vea algunas máquinas. Si el encargo ya contaba, no se cuenta dos veces.
 */
export async function disponiblePara(
  db: D1Database,
  quien: SessionUser,
  o: { id: number; activo_id: number; activo_codigo: string; presupuesto_externo: number | null },
) {
  const u = { ...quien, activos: null };
  const org = orgDe(u);
  const hoy = nowStamp().slice(0, 10);
  const anio = Number(hoy.slice(0, 4));
  const lineas = await presupuestosDe(db, org, anio);
  const suyo = lineas.find((l) => l.activo_id === o.activo_id)?.importe ?? 0;
  const total = totalPresupuesto(lineas, (l) => l.importe);
  if (!total && !suyo) return { anio, ...cabe([], 0) };
  const [gasto, pendiente, guardado] = await Promise.all([
    gastoDelAnio(db, u, anio),
    comprometido(db, u, anio, hoy, o.id),
    guardadoParaImprevistos(db, org, anio),
  ]);
  const maquina = gasto.activos.get(o.activo_id);
  return {
    anio,
    ...cabe(
      [
        {
          // Lo guardado para imprevistos no se gasta hasta que se suelta.
          ...{ maquina: null, presupuesto: total - guardado },
          gastado: gasto.meses.reduce((s, m) => s + m.total, 0) + gasto.despues - gasto.recuperado,
          comprometido: pendiente.cuotas + pendiente.trabajos,
        },
        {
          ...{ maquina: o.activo_codigo, presupuesto: suyo, gastado: maquina?.total ?? 0 },
          comprometido: pendiente.porMaquina.get(o.activo_id) ?? 0,
        },
      ],
      o.presupuesto_externo ?? 0,
    ),
  };
}

export const paraSinPresupuesto = async (db: D1Database, org: number): Promise<boolean> =>
  (await ajustesDe(db, org)).parar_sin_presupuesto === '1';

/** Cambia cada vez que se aprueba un encargo: así dos a la vez no gastan el mismo dinero. */
const APROBADOS = `(SELECT COUNT(*) || ':' || COALESCE(SUM(o.presupuesto_externo), 0) FROM activos a
  JOIN ordenes o ON o.activo_id = a.id WHERE a.organizacion_id = ? AND o.gasto_aprobado IS NOT NULL)`;
export const huellaAprobados = async (db: D1Database, org: number): Promise<string> =>
  (await db.prepare(`SELECT ${APROBADOS} AS h`).bind(org).first<string>('h'))!;
export const mismosAprobados = (db: D1Database, org: number, huella: string) =>
  exigir(db, `${APROBADOS} = ?`, org, huella);

/** Lo que se aprobó sin presupuesto y cómo se arregló después. Se monta en /api/costes. */
export const excesos = new Hono<AppEnv>();

excesos.get('/excesos', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT x.id, x.orden_id, o.titulo, a.codigo AS activo_codigo, x.importe, x.falta, x.urgente, x.motivo, x.creado,
       p.nombre AS creado_por, x.resuelto, q.nombre AS resuelto_por, x.solucion
     FROM gasto_excesos x JOIN ordenes o ON o.id = x.orden_id JOIN activos a ON a.id = o.activo_id
     LEFT JOIN usuarios p ON p.id = x.creado_por LEFT JOIN usuarios q ON q.id = x.resuelto_por
     WHERE x.organizacion_id = ? AND x.anio = ? AND ${filtroActivos(c.get('user'))}
     ORDER BY x.resuelto IS NOT NULL, x.id DESC LIMIT 200`,
  )
    .bind(orgDe(c.get('user')), Number(c.req.query('anio')) || new Date().getUTCFullYear())
    .all<OpResponse<'getCostesExcesos'>[number]>();
  return reply<'getCostesExcesos'>(
    c,
    results.map((x) => ({ ...x, urgente: Boolean(x.urgente) })),
  );
});

excesos.post('/excesos/:id/resolver', async (c) => {
  requirePermiso(c, 'costes.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const x =
    (await db
      .prepare(
        `SELECT x.id, x.orden_id, x.resuelto FROM gasto_excesos x JOIN ordenes o ON o.id = x.orden_id
         JOIN activos a ON a.id = o.activo_id WHERE x.id = ? AND ${filtroActivos(u)}`,
      )
      .bind(param(c))
      .first<{ id: number; orden_id: number; resuelto: string | null }>()) ?? fail(404, 'Eso no existe');
  if (x.resuelto) fail(409, 'Ya está resuelto');
  const solucion = text((await readOpBody<'postCostesExcesosByIdResolver'>(c)).solucion, 'cómo se ha arreglado', 300);
  await db.batch([
    exigir(db, '(SELECT resuelto FROM gasto_excesos WHERE id = ?) IS NULL', x.id),
    db
      .prepare('UPDATE gasto_excesos SET resuelto = ?, resuelto_por = ?, solucion = ? WHERE id = ?')
      .bind(nowStamp(), u.id, solucion, x.id),
    auditar(c, {
      ...{ organizacion_id: orgDe(u), accion: 'costes.resolver_exceso', modulo: 'costes' },
      ...{ objeto: `orden:${x.orden_id}`, detalle: solucion },
    }),
  ]);
  return reply<'postCostesExcesosByIdResolver'>(c, { ok: true });
});
