import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { requirePermiso, tiene } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { flag, oneOf, optionalId, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { ABIERTAS, type Estado } from '../domain/estados.ts';
import { porQueNoSeCierra, TIPOS_VINCULO, tituloPara } from '../domain/vinculos.ts';
import { puedeVer, trabajaEn } from './acceso.ts';
import { laboralesDe, sentenciasCrearOrden } from './crear.ts';
import { apunteHistorial, buscarOrden, type FilaOrden } from './d1-repo.ts';

/** Varias órdenes para una avería, y una orden para varias averías (ADR 0121). Se monta en /api/ordenes. */
export const vinculos = new Hono<AppEnv>();

const ACABADAS = "('cerrada', 'cancelada')";

/** El fallo se cuenta en la avería principal, no en las órdenes que ayudan en ella. */
const sentenciaParteDe = (db: D1Database, orden: string, ...args: number[]): D1PreparedStatement =>
  db
    .prepare(
      `UPDATE ordenes SET parte_de = (SELECT MIN(v.averia_id) FROM orden_vinculos v
         WHERE v.otra_id = ordenes.id AND v.tipo <> 'relacionada') WHERE id = ${orden}`,
    )
    .bind(...args);

const apuntar = (db: D1Database, o: FilaOrden, usuario: number, texto: string): D1PreparedStatement =>
  apunteHistorial(db, o.id, usuario, o.estado as Estado, o.estado as Estado, texto);

vinculos.get('/:id/vinculos', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const o = await buscarOrden(db, param(c), u);
  if (!(await puedeVer(c, o))) fail(404, 'Esa orden no existe');
  type V = OpResponse<'getOrdenesByIdVinculos'>['ordenes'][number];
  type Fila = Omit<V, 'frena'> & { frena: 0 | 1 };
  // Quien solo avisó no ve las órdenes de los demás.
  const taller = tiene(u, 'ordenes.ver_todas') || (await trabajaEn(c, o));
  const lista = async (cual: 'averia_id' | 'otra_id', desde: 'averia_id' | 'otra_id', vale: string): Promise<V[]> => {
    if (!taller) return [];
    const { results } = await db
      .prepare(
        `SELECT v.id, x.id AS orden_id, x.titulo, x.estado, a.codigo AS activo_codigo, v.tipo, v.frena, v.motivo,
           p.nombre AS usuario, v.creado
         FROM orden_vinculos v JOIN ordenes x ON x.id = v.${cual} JOIN activos a ON a.id = x.activo_id
         LEFT JOIN usuarios p ON p.id = v.usuario_id WHERE v.${desde} = ? AND v.tipo ${vale} 'relacionada' ORDER BY v.id`,
      )
      .bind(o.id)
      .all<Fila>();
    return results.map((x) => ({ ...x, frena: x.frena === 1 }));
  };
  const [lleva, ayuda, unas, otras] = await Promise.all([
    lista('otra_id', 'averia_id', '<>'),
    lista('averia_id', 'otra_id', '<>'),
    lista('otra_id', 'averia_id', '='),
    lista('averia_id', 'otra_id', '='),
  ]);
  return reply<'getOrdenesByIdVinculos'>(c, {
    ordenes: lleva,
    averias: ayuda,
    relacionadas: [...unas, ...otras],
    puede_anadir: tiene(u, 'ordenes.planificar') && o.tipo === 'correctiva' && ABIERTAS.includes(o.estado as Estado),
  });
});

/** Une otra orden que ya existe o crea una nueva para la misma avería. */
vinculos.post('/:id/vinculos', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const o = await buscarOrden(db, param(c), u);
  const b = await readOpBody<'postOrdenesByIdVinculos'>(c);
  const tipo = oneOf(b.tipo, TIPOS_VINCULO, 'Para qué es');
  const frena = tipo !== 'relacionada' && flag(b.frena, false);
  const motivo = optionalText(b.motivo, 500);
  if (o.tipo !== 'correctiva' || !ABIERTAS.includes(o.estado as Estado))
    fail(409, 'Solo se añaden órdenes a una avería que sigue abierta');
  const sigue = exigir(db, '(SELECT estado FROM ordenes WHERE id = ?) = ?', o.id, o.estado);
  const unir = (otra: string, ...args: number[]) =>
    db
      .prepare(
        `INSERT INTO orden_vinculos (averia_id, otra_id, tipo, frena, motivo, usuario_id)
         VALUES (?, ${otra}, ?, ?, ?, ?)`,
      )
      .bind(o.id, ...args, tipo, frena ? 1 : 0, motivo, u.id);

  const otraId = optionalId(b.orden_id, 'Orden');
  if (otraId === null) {
    if (tipo === 'relacionada') fail(400, 'Elige la orden con la que tiene que ver');
    const nueva = '(SELECT MAX(id) FROM ordenes)';
    const r = await db.batch<{ id: number }>([
      ...sentenciasCrearOrden(
        db,
        {
          ...{ activo_id: o.activo_id, tipo: 'correctiva', modalidad: 'diferido', prioridad: o.prioridad },
          ...{ estado: 'pendiente', solicitante_id: u.id, especialidad: o.especialidad },
          titulo: optionalText(b.titulo, 160) || tituloPara(tipo, o.titulo),
          descripcion: motivo,
          comentario: `Para la avería ${o.id}`,
        },
        await laboralesDe(db, o),
      ),
      sigue,
      unir(nueva),
      sentenciaParteDe(db, nueva),
      db
        .prepare(
          `INSERT INTO ordenes_historial (orden_id, usuario_id, de, a, comentario)
           VALUES (?, ?, ?, ?, 'Se abre otra orden para esta avería: ' || ${nueva})`,
        )
        .bind(o.id, u.id, o.estado, o.estado),
    ]);
    return reply<'postOrdenesByIdVinculos'>(c, { id: r[0]!.results[0]!.id }, 201);
  }

  const otra = await buscarOrden(db, otraId, u);
  if (otra.id === o.id) fail(400, 'Es la misma orden');
  if (tipo !== 'relacionada' && ['cancelada', 'aviso'].includes(otra.estado))
    fail(409, otra.estado === 'aviso' ? 'Ese aviso está sin aprobar' : 'Esa orden está cancelada');
  const ya = await db
    .prepare(
      'SELECT 1 FROM orden_vinculos WHERE (averia_id = ?1 AND otra_id = ?2) OR (averia_id = ?2 AND otra_id = ?1)',
    )
    .bind(o.id, otra.id)
    .first();
  if (ya) fail(409, 'Esas dos órdenes ya están unidas');
  // Dos averías que se esperan una a otra no se cerrarían nunca.
  const vuelta = await db
    .prepare(
      `WITH RECURSIVE baja(id) AS (SELECT ?1 UNION SELECT v.otra_id FROM orden_vinculos v JOIN baja b ON b.id = v.averia_id
         WHERE v.tipo <> 'relacionada') SELECT 1 FROM baja WHERE id = ?2`,
    )
    .bind(otra.id, o.id)
    .first();
  if (vuelta && tipo !== 'relacionada') fail(409, 'No puede ser: esa orden ya depende de esta');
  await db.batch([
    sigue,
    exigir(db, '(SELECT estado FROM ordenes WHERE id = ?) = ?', otra.id, otra.estado),
    unir('?', otra.id),
    sentenciaParteDe(db, '?', otra.id),
    apuntar(db, o, u.id, `Unida a la orden ${otra.id}`),
    apuntar(db, otra, u.id, `Unida a la orden ${o.id}`),
  ]);
  return reply<'postOrdenesByIdVinculos'>(c, { id: otra.id }, 201);
});

vinculos.post('/:id/vinculos/:vinculo/quitar', async (c) => {
  requirePermiso(c, 'ordenes.planificar');
  const db = c.env.DB;
  const u = c.get('user');
  const o = await buscarOrden(db, param(c), u);
  const motivo = text((await readOpBody<'postOrdenesByIdVinculosByVinculoQuitar'>(c)).motivo, 'por qué', 500);
  const v = await db
    .prepare('SELECT id, averia_id, otra_id FROM orden_vinculos WHERE id = ?1 AND (averia_id = ?2 OR otra_id = ?2)')
    .bind(param(c, 'vinculo'), o.id)
    .first<{ id: number; averia_id: number; otra_id: number }>();
  if (!v) fail(404, 'Esas órdenes no están unidas');
  const otra = await buscarOrden(db, v.averia_id === o.id ? v.otra_id : v.averia_id, u);
  const averia = v.averia_id === o.id ? o : otra;
  if (['cerrada', 'cancelada'].includes(averia.estado)) fail(409, 'Esa avería ya está cerrada: lo unido se queda así');
  await db.batch([
    exigir(db, '(SELECT estado FROM ordenes WHERE id = ?) = ?', averia.id, averia.estado),
    db.prepare('DELETE FROM orden_vinculos WHERE id = ?').bind(v.id),
    sentenciaParteDe(db, '?', v.otra_id),
    apuntar(db, o, u.id, `Ya no va unida a la orden ${otra.id}: ${motivo}`),
    apuntar(db, otra, u.id, `Ya no va unida a la orden ${o.id}: ${motivo}`),
  ]);
  return reply<'postOrdenesByIdVinculosByVinculoQuitar'>(c, { ok: true });
});

/**
 * Lo que las órdenes unidas piden al cerrar o cancelar una avería, y a quién se avisa al cerrar o cancelar una de ellas.
 * Nada se cierra ni se cancela solo.
 */
export async function sentenciasVinculos(
  db: D1Database,
  o: FilaOrden,
  accion: string,
  comentario: string,
  quien: { id: number; org: number },
): Promise<D1PreparedStatement[]> {
  const stmts: D1PreparedStatement[] = [];
  const abiertas = `NOT EXISTS (SELECT 1 FROM orden_vinculos v JOIN ordenes x ON x.id = v.otra_id
     WHERE v.averia_id = ? AND x.estado NOT IN ${ACABADAS}`;
  if (accion === 'cerrar') {
    const { results } = await db
      .prepare(
        `SELECT x.id, x.estado FROM orden_vinculos v JOIN ordenes x ON x.id = v.otra_id
         WHERE v.averia_id = ? AND v.frena = 1 ORDER BY x.id`,
      )
      .bind(o.id)
      .all<{ id: number; estado: string }>();
    const falta = porQueNoSeCierra(results, comentario);
    if (falta) fail(409, falta);
    stmts.push(exigir(db, `${abiertas} AND v.frena = 1)`, o.id));
  }
  if (accion === 'cancelar' || accion === 'rechazar') {
    const abierta = await db
      .prepare(
        `SELECT x.id FROM orden_vinculos v JOIN ordenes x ON x.id = v.otra_id
         WHERE v.averia_id = ? AND v.tipo <> 'relacionada' AND x.estado NOT IN ${ACABADAS} ORDER BY x.id LIMIT 1`,
      )
      .bind(o.id)
      .first<{ id: number }>();
    if (abierta)
      fail(
        409,
        `La orden ${abierta.id} es de esta avería y sigue abierta: ciérrala, cancélala o quítala de aquí antes`,
      );
    stmts.push(exigir(db, `${abiertas} AND v.tipo <> 'relacionada')`, o.id));
  }
  if (accion !== 'cerrar' && accion !== 'cancelar') return stmts;
  // Las averías que esperaban a esta orden.
  const { results: esperan } = await db
    .prepare(
      `SELECT x.id, x.titulo, EXISTS (SELECT 1 FROM orden_vinculos w JOIN ordenes y ON y.id = w.otra_id
           WHERE w.averia_id = x.id AND w.frena = 1 AND w.otra_id <> ?1 AND y.estado NOT IN ${ACABADAS}) AS faltan
       FROM orden_vinculos v JOIN ordenes x ON x.id = v.averia_id
       WHERE v.otra_id = ?1 AND v.frena = 1 AND x.estado NOT IN ${ACABADAS} LIMIT 10`,
    )
    .bind(o.id)
    .all<{ id: number; titulo: string; faltan: 0 | 1 }>();
  for (const x of esperan) {
    if (accion === 'cerrar' && x.faltan) continue;
    stmts.push(
      ...sentenciasNotificar(db, {
        ...{ para: 'ordenes.planificar', organizacion: quien.org, tipo: 'parte_por_validar', salvo: quien.id },
        texto: (accion === 'cerrar'
          ? `Ya están cerradas las órdenes que esperaba la avería ${x.id}: ${x.titulo}`
          : `Se ha cancelado la orden ${o.id}, que hacía falta para la avería ${x.id}: mira qué se hace`
        ).slice(0, 300),
        enlace: `/ordenes/${x.id}`,
      }),
    );
  }
  return stmts;
}

/** Al unir un aviso repetido a otra avería, las órdenes que llevaba pasan a esa. */
export const sentenciasPasarVinculos = (db: D1Database, de: number, a: number): D1PreparedStatement[] => [
  db.prepare('UPDATE OR IGNORE orden_vinculos SET averia_id = ?1 WHERE averia_id = ?2').bind(a, de),
  db.prepare('UPDATE OR IGNORE orden_vinculos SET otra_id = ?1 WHERE otra_id = ?2').bind(a, de),
  db.prepare('DELETE FROM orden_vinculos WHERE averia_id = ?1 OR otra_id = ?1').bind(de),
  db
    .prepare(
      `UPDATE ordenes SET parte_de = (SELECT MIN(v.averia_id) FROM orden_vinculos v
         WHERE v.otra_id = ordenes.id AND v.tipo <> 'relacionada')
       WHERE parte_de = ?1 OR id = ?1 OR id IN (SELECT otra_id FROM orden_vinculos WHERE averia_id = ?2)`,
    )
    .bind(de, a),
];
