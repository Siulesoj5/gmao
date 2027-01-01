import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { Gasto } from '../domain/cierres.ts';
import { faltanDatos } from './cargos.ts';
import { gastoDelAnio } from './gasto.ts';

/** Cerrar los meses de gasto, para que lo que llegue tarde no cambie lo que ya se dio por bueno. En /api/costes. */
export const cierres = new Hono<AppEnv>();

export type Cierre = OpResponse<'getCostes'>['cierres'][number] & Gasto & { ajuste: number };

/** Todos los de un año, también los que se volvieron a abrir. */
export async function cierresDe(db: D1Database, org: number, anio: number): Promise<Cierre[]> {
  const { results } = await db
    .prepare(
      `SELECT x.id, x.mes, x.mano_obra, x.repuestos, x.otros_materiales, x.externo, x.ajuste,
         round(x.mano_obra + x.repuestos + x.otros_materiales + x.externo, 2) AS total, x.motivo, x.creado,
         p.nombre AS creado_por, x.reabierto, q.nombre AS reabierto_por, x.reabierto_motivo
       FROM coste_cierres x LEFT JOIN usuarios p ON p.id = x.creado_por LEFT JOIN usuarios q ON q.id = x.reabierto_por
       WHERE x.organizacion_id = ? AND x.mes BETWEEN ? AND ? ORDER BY x.mes, x.id`,
    )
    .bind(org, `${anio}-01`, `${anio}-12`)
    .all<Cierre>();
  return results;
}

/** Se cierra lo de toda la organización: quien solo ve algunas máquinas no puede. */
function exigirTodo(c: Context<AppEnv>) {
  requirePermiso(c, 'costes.gestionar');
  if (c.get('user').activos) fail(403, 'Solo lo puede hacer quien ve todas las máquinas');
}

const sinCerrar = (db: D1Database, org: number, mes: string) =>
  exigir(
    db,
    `NOT EXISTS (SELECT 1 FROM coste_cierres WHERE organizacion_id = ? AND substr(mes, 1, 4) = ? AND mes >= ?
       AND reabierto IS NULL)`,
    ...[org, mes.slice(0, 4), mes],
  );

cierres.post('/cierres', async (c) => {
  exigirTodo(c);
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postCostesCierres'>(c);
  const mes = typeof b.mes === 'string' && /^20\d\d-(0[1-9]|1[0-2])$/.test(b.mes) ? b.mes : fail(400, 'Falta el mes');
  if (mes >= nowStamp().slice(0, 7)) fail(400, 'Ese mes todavía no ha acabado');
  const g = await gastoDelAnio(db, u, Number(mes.slice(0, 4)));
  const i = Number(mes.slice(5)) - 1;
  if (g.meses[i]!.cerrado) fail(409, 'Ese mes ya está cerrado');
  if (i > 0 && !g.meses[i - 1]!.cerrado) fail(409, 'Antes hay que cerrar los meses anteriores');
  const faltan = (await faltanDatos(c, Number(mes.slice(0, 4)))).filter((o) => o.mes === mes).length;
  const motivo = optionalText(b.motivo, 300);
  if (faltan && !motivo) fail(400, 'Faltan datos de ese mes. Di por qué se cierra así');
  const m = g.meses[i]!;
  const r = await db.batch([
    sinCerrar(db, org, mes),
    db
      .prepare(
        `INSERT INTO coste_cierres (organizacion_id, mes, mano_obra, repuestos, otros_materiales, externo, ajuste, motivo,
           creado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(org, mes, m.mano_obra, m.repuestos, m.otros_materiales, m.externo, m.ajuste, motivo, u.id),
    auditar(c, {
      ...{ organizacion_id: org, accion: 'costes.cerrar_mes', modulo: 'costes', objeto: `mes:${mes}` },
      ...{ detalle: mes, motivo },
    }),
  ]);
  return reply<'postCostesCierres'>(c, { id: r[1]!.meta.last_row_id }, 201);
});

/** Solo el último cerrado del año, porque los siguientes cuentan con él. */
cierres.post('/cierres/:id/reabrir', async (c) => {
  exigirTodo(c);
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const x =
    (await db
      .prepare('SELECT id, mes, reabierto FROM coste_cierres WHERE id = ? AND organizacion_id = ?')
      .bind(param(c), org)
      .first<{ id: number; mes: string; reabierto: string | null }>()) ?? fail(404, 'Ese cierre no existe');
  if (x.reabierto) fail(409, 'Ese mes ya se volvió a abrir');
  const motivo = text((await readOpBody<'postCostesCierresByIdReabrir'>(c)).motivo, 'el motivo', 300);
  const ultimo = (await cierresDe(db, org, Number(x.mes.slice(0, 4)))).filter((y) => !y.reabierto).at(-1);
  if (ultimo?.id !== x.id) fail(409, 'Antes hay que abrir los meses siguientes');
  await db.batch([
    exigir(db, '(SELECT reabierto FROM coste_cierres WHERE id = ?) IS NULL', x.id),
    db
      .prepare('UPDATE coste_cierres SET reabierto = ?, reabierto_por = ?, reabierto_motivo = ? WHERE id = ?')
      .bind(nowStamp(), u.id, motivo, x.id),
    exigir(
      db,
      `NOT EXISTS (SELECT 1 FROM coste_cierres WHERE organizacion_id = ? AND substr(mes, 1, 4) = ? AND mes > ?
         AND reabierto IS NULL)`,
      ...[org, x.mes.slice(0, 4), x.mes],
    ),
    auditar(c, {
      ...{ organizacion_id: org, accion: 'costes.reabrir_mes', modulo: 'costes', objeto: `mes:${x.mes}` },
      ...{ detalle: x.mes, motivo },
    }),
  ]);
  return reply<'postCostesCierresByIdReabrir'>(c, { ok: true });
});
