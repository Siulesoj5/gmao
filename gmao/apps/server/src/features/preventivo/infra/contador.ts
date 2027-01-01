import { type Context, Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { enTexto } from '../../../shared/correcciones.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, optionalId, optionalNumber, param } from '../../../shared/http.ts';
import { contadoresDe } from '../../activos/infra/contadores.ts';
import { avisarPropuesta, conAprobacion } from './versiones.ts';

/** Un plan que también toca al llegar a unos kilómetros, ciclos o piezas (ADR 0145). Se monta en /api/planes. */
export const contadorDePlan = new Hono<AppEnv>();

/** Los planes que se acaban de hacer, o de saltar, vuelven a contar desde lo que lleva ahora su contador. */
export const contarDesdeAhora = (db: D1Database, planes: readonly number[]): D1PreparedStatement =>
  db
    .prepare(
      `UPDATE plan_contadores SET ultimo = (SELECT valor FROM contadores WHERE id = contador_id)
       WHERE plan_id IN (SELECT value FROM json_each(?))`,
    )
    .bind(JSON.stringify(planes));

async function planDe(c: Context<AppEnv>) {
  const u = c.get('user');
  return (
    (await c.env.DB.prepare(
      `SELECT p.id, p.titulo, p.activo_id FROM planes p JOIN activos a ON a.id = p.activo_id
       WHERE p.id = ? AND ${filtroActivos(u)}`,
    )
      .bind(param(c))
      .first<{ id: number; titulo: string; activo_id: number }>()) ?? fail(404, 'Ese plan no existe')
  );
}
type Puesto = NonNullable<OpResponse<'getPlanesByIdContador'>['puesto']>;
const puestoDe = (db: D1Database, plan: number) =>
  db
    .prepare(
      `SELECT k.contador_id, ct.nombre, ct.unidad, k.cada, k.ultimo, ct.valor, k.pedido_por, q.nombre AS pedido,
         k.aprobado, ct.activo_id = p.activo_id AS vale
       FROM plan_contadores k JOIN contadores ct ON ct.id = k.contador_id JOIN planes p ON p.id = k.plan_id
       LEFT JOIN usuarios q ON q.id = k.pedido_por WHERE k.plan_id = ?`,
    )
    .bind(plan)
    .first<Puesto>();
const apuntar = (c: Context<AppEnv>, plan: number, detalle: string) =>
  c.env.DB.prepare("INSERT INTO plan_cambios (plan_id, que, detalle, usuario_id) VALUES (?, 'cambiado', ?, ?)").bind(
    plan,
    detalle,
    c.get('user').id,
  );

contadorDePlan.get('/:id/contador', async (c) => {
  const p = await planDe(c);
  const [puesto, contadores] = await Promise.all([puestoDe(c.env.DB, p.id), contadoresDe(c.env.DB, p.activo_id)]);
  return reply<'getPlanesByIdContador'>(c, {
    puesto,
    contadores: contadores.map(({ id, nombre, unidad, valor, al_dia }) => ({ id, nombre, unidad, valor, al_dia })),
  });
});

/** Ponerle un contador, cambiar cada cuánto o quitárselo. */
contadorDePlan.put('/:id/contador', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const p = await planDe(c);
  const b = await readOpBody<'putPlanesByIdContador'>(c);
  const id = optionalId(b.contador_id, 'Contador');
  const antes = await puestoDe(db, p.id);
  const que = (x: { cada: number; unidad: string; nombre: string } | null) =>
    x ? `cada ${enTexto(x.cada)} ${x.unidad} (${x.nombre})` : 'sin contador';
  if (id === null) {
    if (!antes) fail(409, 'No tiene ningún contador');
    await db.batch([
      db.prepare('DELETE FROM plan_contadores WHERE plan_id = ?').bind(p.id),
      apuntar(c, p.id, `Deja de tocar ${que(antes)}`),
      auditar(c, {
        ...{ accion: 'planes.contador', modulo: 'preventivo', objeto: `plan:${p.id}`, detalle: que(null) },
      }),
    ]);
    return reply<'putPlanesByIdContador'>(c, { por_aprobar: false });
  }
  const x =
    (await db
      .prepare('SELECT id, nombre, unidad, valor FROM contadores WHERE id = ? AND activo_id = ? AND retirado = 0')
      .bind(id, p.activo_id)
      .first<{ id: number; nombre: string; unidad: string; valor: number }>()) ??
    fail(400, 'Ese contador no es de esta máquina');
  const cada = optionalNumber(b.cada, 'Cada cuánto', 0.01, 1e9) ?? fail(400, 'Falta cada cuánto toca');
  const ultimo = optionalNumber(b.ultimo, 'La última vez', 0, 1e9) ?? x.valor;
  if (ultimo > x.valor)
    fail(400, `La última vez no puede pasar de lo que lleva ahora (${enTexto(x.valor)} ${x.unidad})`);
  const espera = await conAprobacion(db, orgDe(u));
  const detalle = `También ${que({ ...x, cada })}`;
  await db.batch([
    db
      .prepare(
        `INSERT OR REPLACE INTO plan_contadores (plan_id, contador_id, cada, ultimo, pedido_por, aprobado, aprobado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(p.id, x.id, cada, ultimo, u.id, espera ? null : nowStamp(), espera ? null : u.id),
    apuntar(c, p.id, espera ? `${detalle}, sin aprobar` : detalle),
    auditar(c, { ...{ accion: 'planes.contador', modulo: 'preventivo', objeto: `plan:${p.id}`, detalle } }),
    ...(espera
      ? avisarPropuesta(
          ...([db, orgDe(u), u.id, `Por aprobar: «${p.titulo}», ${detalle.toLowerCase()}`] as const),
          `/preventivo/planes/${p.id}`,
        )
      : []),
  ]);
  return reply<'putPlanesByIdContador'>(c, { por_aprobar: espera });
});

contadorDePlan.post('/:id/contador/aprobar', async (c) => {
  requirePermiso(c, 'preventivo.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const p = await planDe(c);
  const x = (await puestoDe(db, p.id)) ?? fail(404, 'No tiene ningún contador');
  if (x.aprobado) fail(409, 'Ya está aprobado');
  if (x.pedido_por === u.id) fail(403, 'Lo tiene que aprobar otra persona');
  await db.batch([
    db
      .prepare('UPDATE plan_contadores SET aprobado = ?, aprobado_por = ? WHERE plan_id = ?')
      .bind(nowStamp(), u.id, p.id),
    apuntar(c, p.id, `Aprobado: también cada ${enTexto(x.cada)} ${x.unidad} (${x.nombre})`),
  ]);
  return reply<'postPlanesByIdContadorAprobar'>(c, { ok: true });
});
