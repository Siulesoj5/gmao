import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate, optionalText, param } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { puedeVer } from './acceso.ts';
import { apunteHistorial, buscarOrden, type FilaOrden } from './d1-repo.ts';

/**
 * Si una avería ya había pasado en esa máquina, cómo se arregló y si la reparación de entonces sigue en garantía
 * (ADR 0152). Se monta en /api/ordenes.
 */
export const antecedentes = new Hono<AppEnv>();
type R = OpResponse<'getOrdenesByIdAntecedentes'>;
type Anterior = R['lista'][number];

/** Las averías de los doce meses anteriores en la misma máquina con algo en común con esta. Las más recientes, antes. */
const SQL = `SELECT * FROM (
  SELECT o.id, o.titulo, o.fin, o.trabajo_realizado, o.horas_parada, p.nombre AS proveedor,
    CAST(julianday(substr(x.creada, 1, 10)) - julianday(substr(o.fin, 1, 10)) AS INTEGER) AS dias,
    o.elemento_id IS NOT NULL AND o.elemento_id = x.elemento_id AS mismo_elemento,
    o.modo IS NOT NULL AND o.modo = x.modo AS mismo_modo,
    EXISTS (SELECT 1 FROM orden_sintomas s JOIN orden_sintomas t ON t.sintoma = s.sintoma
      WHERE s.orden_id = o.id AND t.orden_id = x.id) AS mismo_sintoma,
    (SELECT MAX(g.id) FROM coberturas g WHERE g.orden_id = o.id AND g.estado = 'vigente'
      AND g.desde <= substr(x.creada, 1, 10) AND g.hasta >= substr(x.creada, 1, 10)) AS garantia_id
  FROM ordenes x JOIN ordenes o ON o.activo_id = x.activo_id LEFT JOIN proveedores p ON p.id = o.proveedor_id
  WHERE x.id = ? AND o.id <> x.id AND o.tipo = 'correctiva' AND o.sigue_a IS NULL AND o.parte_de IS NULL
    AND o.estado IN ('terminada', 'cerrada') AND o.fin <= x.creada AND o.fin >= datetime(x.creada, '-365 days'))
  WHERE mismo_elemento OR mismo_modo OR mismo_sintoma ORDER BY fin DESC`;

/** La garantía que dio quien hizo esta reparación. */
const garantiaDe = (db: D1Database, orden: number) =>
  db
    .prepare(
      `SELECT id, hasta, excluye FROM coberturas WHERE orden_id = ? AND estado <> 'terminada' ORDER BY id DESC LIMIT 1`,
    )
    .bind(orden)
    .first<NonNullable<R['garantia']>>();

const puedeTenerGarantia = (o: FilaOrden) => o.proveedor_id !== null && ['terminada', 'cerrada'].includes(o.estado);

antecedentes.get('/:id/antecedentes', async (c) => {
  const u = c.get('user');
  const db = c.env.DB;
  const o = await buscarOrden(db, param(c), u);
  if (!(await puedeVer(c, o))) fail(404, 'Esa orden no existe');
  // Quien solo ve lo suyo no ve las otras órdenes de la máquina.
  const todas = tiene(u, 'ordenes.ver_todas');
  const averia = todas && o.tipo === 'correctiva';
  const [lista, analisis, garantia] = await Promise.all([
    averia
      ? db
          .prepare(SQL)
          .bind(o.id)
          .all<Anterior>()
          .then((r) => r.results)
      : [],
    averia && o.elemento_id !== null && u.modulos.mejora
      ? db
          .prepare(
            `SELECT id, titulo, estado FROM analisis WHERE activo_id = ? AND elemento_id = ? AND organizacion_id = ?
             ORDER BY estado = 'abierto' DESC, id DESC LIMIT 1`,
          )
          .bind(o.activo_id, o.elemento_id, orgDe(u))
          .first<NonNullable<R['analisis']>>()
      : null,
    todas && u.modulos.externos ? garantiaDe(db, o.id) : null,
  ]);
  const si = (v: unknown) => Boolean(v);
  return reply<'getOrdenesByIdAntecedentes'>(c, {
    veces: lista.length,
    lista: lista.slice(0, 5).map((x) => ({
      ...x,
      ...{ mismo_elemento: si(x.mismo_elemento), mismo_modo: si(x.mismo_modo), mismo_sintoma: si(x.mismo_sintoma) },
      garantia_id: u.modulos.externos ? x.garantia_id : null,
    })),
    analisis,
    garantia,
    puede_garantia:
      !garantia &&
      puedeTenerGarantia(o) &&
      u.modulos.externos &&
      tiene(u, 'costes.ver') &&
      tiene(u, 'costes.gestionar'),
  });
});

/** Quien la reparó da garantía: desde que se terminó, queda con los demás contratos y garantías de la máquina. */
antecedentes.post('/:id/garantia', async (c) => {
  requirePermiso(c, 'costes.ver');
  requirePermiso(c, 'costes.gestionar');
  const u = c.get('user');
  const db = c.env.DB;
  const o = await buscarOrden(db, param(c), u);
  if (!puedeTenerGarantia(o)) fail(409, 'La garantía la da un proveedor cuando la reparación está terminada');
  if (await garantiaDe(db, o.id)) fail(409, 'Ya tiene apuntada su garantía');
  const b = await readOpBody<'postOrdenesByIdGarantia'>(c);
  const desde = o.fin!.slice(0, 10);
  const hasta = isoDate(b.hasta) ?? fail(400, 'Falta hasta cuándo');
  if (hasta <= desde) fail(400, 'Tiene que acabar después de la reparación');
  const excluye = optionalText(b.excluye, 1000);
  const [alta] = await db.batch([
    db
      .prepare(
        `INSERT INTO coberturas
           (organizacion_id, clase, titulo, proveedor_id, desde, hasta, mano_obra, repuestos, excluye, orden_id)
         VALUES (?, 'garantia', ?, ?, ?, ?, 1, ?, ?, ?)`,
      )
      .bind(
        ...[orgDe(u), `Reparación: ${o.titulo}`.slice(0, 160), o.proveedor_id, desde, hasta],
        ...[b.repuestos === false ? 0 : 1, excluye, o.id],
      ),
    exigir(
      db,
      "(SELECT COUNT(*) FROM coberturas WHERE orden_id = ? AND estado <> 'terminada') = ?",
      ...([o.id, 1] as const),
    ),
    db
      .prepare('INSERT INTO cobertura_activos (cobertura_id, activo_id) VALUES ((SELECT MAX(id) FROM coberturas), ?)')
      .bind(o.activo_id),
    db
      .prepare(
        `INSERT INTO cobertura_cambios (cobertura_id, que, detalle, usuario_id)
         VALUES ((SELECT MAX(id) FROM coberturas), 'creada', ?, ?)`,
      )
      .bind(`Por la reparación de la orden ${o.id}`, u.id),
    apunteHistorial(db, o.id, u.id, o.estado, o.estado, `La reparación tiene garantía hasta el ${hasta}`),
    auditar(c, {
      accion: 'coberturas.crear',
      modulo: 'externos',
      objeto: `orden:${o.id}`,
      detalle: 'De una reparación',
    }),
  ]);
  return reply<'postOrdenesByIdGarantia'>(c, { id: Number(alta!.meta.last_row_id) }, 201);
});
