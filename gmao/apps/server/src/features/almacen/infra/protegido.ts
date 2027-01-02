import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { filtroActivos, orgDe, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { isoDate, nowStamp, optionalId, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { buscarOrden } from '../../ordenes/infra/d1-repo.ts';
import { diaEn } from '../../plan/domain/semana.ts';
import { elegirAutorizacion, incoherencias, queda, repartir, tocaProteccion } from '../domain/protegido.ts';
import { ajenoSinPermiso, permisoDeUso } from './ajeno.ts';
import { zonaDe } from './inventarios.ts';
import { disponibleEnOrganizacion, reservado, sinJuntar } from './stock.ts';

/**
 * Material protegido (ADR 0211): lo que no se gasta ni se reserva de un repuesto sin una autorización. Se protege una
 * cantidad en la organización entera, no en un almacén. Se monta en /api/almacen.
 */
export const protegido = new Hono<AppEnv>();

type Salida = OpResponse<'getAlmacenProtegido'>;
type Autorizacion = Salida['autorizaciones'][number];
const hoyEn = async (db: D1Database, org: number) => diaEn(await zonaDe(db, org), nowStamp());

/** Lo que hay y es nuestro o está en consigna. Lo de terceros va con el permiso de su dueño. SQL fijo. */
const HAY = (rep: string, org: string) => `COALESCE((SELECT SUM(e.cantidad) FROM existencias e
  JOIN almacenes al ON al.id = e.almacen_id
  WHERE e.repuesto_id = ${rep} AND al.organizacion_id = ${org} AND al.tipo <> 'terceros'), 0)`;
const PROTEGIDA = (rep: string, org: string) => `COALESCE((SELECT cantidad FROM material_protegido
  WHERE organizacion_id = ${org} AND repuesto_id = ${rep} AND retirado IS NULL), 0)`;
const USADO = (id: string) =>
  `max(0, round(COALESCE((SELECT SUM(protegida) FROM movimientos WHERE autorizacion_id = ${id}), 0), 4))`;

const AUTORIZACIONES = `SELECT x.id, x.repuesto_id, r.codigo AS repuesto, r.unidad, x.orden_id, o.titulo AS orden,
    a.codigo AS maquina, x.cantidad, ${USADO('x.id')} AS usado, x.hasta, x.motivo, x.estado, x.pedido_por AS pedido_por_id,
    p.nombre AS pedido_por, x.creado, x.decidido_por AS decidido_por_id, d.nombre AS decidido_por, x.decidido, x.respuesta
  FROM autorizaciones_protegido x JOIN repuestos r ON r.id = x.repuesto_id LEFT JOIN ordenes o ON o.id = x.orden_id
    LEFT JOIN activos a ON a.id = o.activo_id LEFT JOIN usuarios p ON p.id = x.pedido_por
    LEFT JOIN usuarios d ON d.id = x.decidido_por`;

interface Proteccion {
  codigo: string;
  cantidad: number;
  dos_personas: 0 | 1;
  hay: number;
}
const proteccionDe = (db: D1Database, org: number, repuesto: number) =>
  db
    .prepare(
      `SELECT r.codigo, x.cantidad, x.dos_personas, ${HAY('r.id', '?1')} AS hay FROM material_protegido x
         JOIN repuestos r ON r.id = x.repuesto_id
       WHERE x.organizacion_id = ?1 AND x.repuesto_id = ?2 AND x.retirado IS NULL`,
    )
    .bind(org, repuesto)
    .first<Proteccion>();

/** La autorización con la que se toca lo protegido, o el motivo por el que no se puede. */
async function autorizacionPara(
  db: D1Database,
  p: Proteccion,
  x: { org: number; repuesto: number; toca: number; orden: number | null; persona: number; para: string },
): Promise<Autorizacion> {
  const { results } = await db
    .prepare(`${AUTORIZACIONES} WHERE x.organizacion_id = ? AND x.repuesto_id = ? AND x.estado = 'vale'`)
    .bind(x.org, x.repuesto)
    .all<Autorizacion>();
  return (
    elegirAutorizacion(results, { ...x, dosPersonas: Boolean(p.dos_personas), hoy: await hoyEn(db, x.org) }) ??
    fail(
      409,
      `De ${p.codigo} hay ${p.cantidad} protegidos: para ${x.para} hace falta permiso para ${x.toca}. Se pide en «Material protegido»`,
    )
  );
}

/** Que al guardar siga valiendo y le quede bastante. */
const sigueValiendo = (db: D1Database, id: number, toca: number) =>
  exigir(
    db,
    `(SELECT estado = 'vale' AND cantidad + 0.0001 >= ?2 + ${USADO('?1')} FROM autorizaciones_protegido WHERE id = ?1)`,
    ...[id, toca],
  );

const avisar = (
  db: D1Database,
  p: Proteccion,
  x: { org: number; repuesto: number; toca: number; persona: number; orden: number | null },
  que: string,
) =>
  sentenciasNotificar(db, {
    ...{ para: 'almacen.gestionar', organizacion: x.org, salvo: x.persona, tipo: 'stock' },
    texto: `${que} ${x.toca} de lo protegido de ${p.codigo}${x.orden === null ? '' : ` para la orden ${x.orden}`}`,
    enlace: '/almacen/protegido',
  });

/** Los permisos con los que sale algo del almacén y lo que hay que comprobar al guardarlo: el de su dueño y el de lo protegido. */
export async function permisosDeSalida(
  db: D1Database,
  org: number,
  x: {
    almacen: number;
    repuesto: number;
    cantidad: number;
    persona: number;
    orden?: { id: number; activo_id: number };
  },
) {
  const uso = await permisoDeUso(db, org, { ...x, activo: x.orden?.activo_id ?? null });
  const nada = { autorizacion_id: null as number | null, protegida: null as number | null };
  const p = uso.permiso_id === null ? await proteccionDe(db, org, x.repuesto) : null;
  if (!p) return { comprobar: uso.comprobar, movimiento: { permiso_id: uso.permiso_id, ...nada } };
  const toca = tocaProteccion(x.cantidad, p.hay, p.cantidad);
  const orden = x.orden?.id ?? null;
  const de = { org, repuesto: x.repuesto, persona: x.persona, toca, orden };
  const a = toca > 0 ? await autorizacionPara(db, p, { ...de, para: `sacar ${x.cantidad}` }) : null;
  return {
    comprobar: [
      // Que otra salida a la vez no haga que se toque más de lo autorizado.
      exigir(
        db,
        `min(?3, max(0, ${PROTEGIDA('?2', '?1')} - ${HAY('?2', '?1')} + ?3)) <= ?4 + 0.0001`,
        ...[org, x.repuesto, x.cantidad, toca],
      ),
      ...(a ? [sigueValiendo(db, a.id, toca), ...avisar(db, p, de, 'Se han sacado')] : []),
    ],
    movimiento: { permiso_id: null, ...(a ? { autorizacion_id: a.id, protegida: toca } : nada) },
  };
}

/** Lo devuelto de una orden vuelve a contar en la autorización con la que salió. */
export async function vuelveALoProtegido(db: D1Database, orden: number, repuesto: number, cantidad: number) {
  const x = await db
    .prepare(
      `SELECT autorizacion_id, round(SUM(protegida), 4) AS n FROM movimientos
       WHERE orden_id = ? AND repuesto_id = ? AND autorizacion_id IS NOT NULL
       GROUP BY autorizacion_id HAVING round(SUM(protegida), 4) > 0 ORDER BY autorizacion_id DESC LIMIT 1`,
    )
    .bind(orden, repuesto)
    .first<{ autorizacion_id: number; n: number }>();
  return x ? { autorizacion_id: x.autorizacion_id, protegida: -Math.min(x.n, cantidad) } : {};
}

/**
 * ¿Se puede reservar? No se cuenta con lo de otras empresas que no se podría gastar, y para reservar de lo protegido hace
 * falta la misma autorización que para sacarlo. Reservar no la gasta: se vuelve a mirar al sacarlo.
 */
export async function permisosDeReserva(
  db: D1Database,
  org: number,
  x: { repuesto: number; cantidad: number; persona: number; orden: { id: number; activo_id: number } },
): Promise<D1PreparedStatement[]> {
  const disponible = await disponibleEnOrganizacion(db, x.repuesto, org, x.orden.id);
  if (disponible < x.cantidad) fail(409, `No hay bastante disponible para reservar (quedan ${disponible})`);
  const ajeno = await ajenoSinPermiso(db, org, { repuesto: x.repuesto, activo: x.orden.activo_id });
  const libre = Math.round((disponible - ajeno) * 10_000) / 10_000;
  if (libre < x.cantidad)
    fail(409, `Quedan ${disponible}, pero ${ajeno} son de otra empresa y no hay permiso para gastarlos`);
  const p = await proteccionDe(db, org, x.repuesto);
  const toca = p ? tocaProteccion(x.cantidad, libre, Math.min(p.cantidad, p.hay)) : 0;
  if (!p || toca <= 0) return [];
  const de = { org, repuesto: x.repuesto, persona: x.persona, toca, orden: x.orden.id };
  const a = await autorizacionPara(db, p, { ...de, para: `reservar ${x.cantidad}` });
  return [sigueValiendo(db, a.id, toca), ...avisar(db, p, de, 'Se han reservado')];
}

protegido.get('/protegido', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const uno = Number(c.req.query('repuesto_id')) || null;
  const suyo = uno === null ? '' : ` AND x.repuesto_id = ${String(uno)}`;
  const [articulos, autorizaciones, antes] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT r.id, r.codigo, r.descripcion, r.unidad, r.stock_minimo, r.stock_critico, r.stock_maximo, r.punto_pedido,
           x.cantidad AS protegida, x.dos_personas, x.motivo, p.nombre AS usuario, x.creado,
           ${HAY('r.id', '?1')} AS hay, ${reservado('r.id', '?1')} AS pedido
         FROM material_protegido x JOIN repuestos r ON r.id = x.repuesto_id LEFT JOIN usuarios p ON p.id = x.usuario_id
         WHERE x.organizacion_id = ?1 AND x.retirado IS NULL${suyo} ORDER BY r.codigo`,
      )
      .bind(org),
    db
      .prepare(
        `${AUTORIZACIONES} WHERE x.organizacion_id = ?${suyo} AND (x.orden_id IS NULL OR ${filtroActivos(u)})
         ORDER BY x.estado <> 'pedida', x.id DESC LIMIT 200`,
      )
      .bind(org),
    db
      .prepare(
        `SELECT x.id, r.codigo AS repuesto, r.unidad, x.cantidad, x.motivo, x.creado, x.retirado, p.nombre AS usuario
         FROM material_protegido x JOIN repuestos r ON r.id = x.repuesto_id LEFT JOIN usuarios p ON p.id = x.retirado_por
         WHERE x.organizacion_id = ? AND x.retirado IS NOT NULL${suyo} ORDER BY x.id DESC LIMIT 50`,
      )
      .bind(org),
  ]);
  type Fila = Parameters<typeof incoherencias>[0] & { hay: number; pedido: number; dos_personas: number } & Pick<
      Salida['articulos'][number],
      'id' | 'codigo' | 'descripcion' | 'unidad' | 'motivo' | 'usuario' | 'creado'
    >;
  return reply<'getAlmacenProtegido'>(c, {
    hoy: await hoyEn(db, org),
    articulos: (articulos!.results as unknown as Fila[]).map((f) => ({
      ...{ id: f.id, codigo: f.codigo, descripcion: f.descripcion, unidad: f.unidad, motivo: f.motivo },
      ...{ usuario: f.usuario, creado: f.creado, hay: f.hay, protegida: f.protegida },
      ...{ dos_personas: Boolean(f.dos_personas), ...repartir(f.hay, f.protegida, f.pedido) },
      avisos: incoherencias(f),
    })),
    autorizaciones: autorizaciones!.results as unknown as Autorizacion[],
    antes: antes!.results as unknown as Salida['antes'],
  });
});

/** Proteger una cantidad, cambiarla o, con cero, dejar de protegerla. */
protegido.post('/protegido', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const b = await readOpBody<'postAlmacenProtegido'>(c);
  const id = optionalId(b.repuesto_id, 'Repuesto') ?? fail(400, 'Falta el repuesto');
  const cantidad = optionalNumber(b.cantidad, 'Cuánto', 0, 1_000_000) ?? fail(400, 'Falta cuánto se protege');
  const motivo = text(b.motivo, 'por qué', 300);
  const dos = b.dos_personas ? 1 : 0;
  const r =
    (await db
      .prepare('SELECT codigo FROM repuestos WHERE id = ? AND activo = 1')
      .bind(id)
      .first<{ codigo: string }>()) ?? fail(400, 'Ese repuesto no existe o está dado de baja');
  await sinJuntar(db, id);
  const antes = await proteccionDe(db, org, id);
  if (!antes && cantidad === 0) fail(409, 'No estaba protegido');
  await db.batch([
    db
      .prepare(
        `UPDATE material_protegido SET retirado = ?, retirado_por = ?
         WHERE organizacion_id = ? AND repuesto_id = ? AND retirado IS NULL`,
      )
      .bind(nowStamp(), u.id, org, id),
    ...(cantidad > 0
      ? [
          db
            .prepare(
              `INSERT INTO material_protegido (organizacion_id, repuesto_id, cantidad, dos_personas, motivo, usuario_id)
               VALUES (?, ?, ?, ?, ?, ?)`,
            )
            .bind(org, id, cantidad, dos, motivo, u.id),
        ]
      : []),
    auditar(c, {
      ...{ accion: 'almacen.proteger', modulo: 'almacen', objeto: `repuesto:${id}`, motivo },
      detalle: `${r.codigo}: de ${antes?.cantidad ?? 0} a ${cantidad}${dos && cantidad ? ', con dos personas' : ''}`,
    }),
  ]);
  return reply<'postAlmacenProtegido'>(c, { ok: true });
});

/** Quien trabaja lo pide. Si lo apunta quien lleva el almacén y no hacen falta dos personas, ya vale. */
protegido.post('/protegido/autorizaciones', async (c) => {
  const u = c.get('user');
  const gestiona = tiene(u, 'almacen.gestionar');
  if (!gestiona && !tiene(u, 'ordenes.planificar')) requirePermiso(c, 'almacen.consumir');
  const db = c.env.DB;
  const org = orgDe(u);
  const b = await readOpBody<'postAlmacenProtegidoAutorizaciones'>(c);
  const id = optionalId(b.repuesto_id, 'Repuesto') ?? fail(400, 'Falta el repuesto');
  const orden = optionalId(b.orden_id, 'Orden');
  const cantidad = optionalNumber(b.cantidad, 'Cuánto', 0.001, 100_000) ?? fail(400, 'Falta cuánto');
  const hasta = isoDate(b.hasta) ?? fail(400, 'Falta hasta cuándo');
  const motivo = text(b.motivo, 'por qué', 300);
  if (hasta < (await hoyEn(db, org))) fail(400, 'Ese día ya ha pasado');
  const p = (await proteccionDe(db, org, id)) ?? fail(409, 'Ese repuesto no está protegido');
  if (cantidad > p.cantidad) fail(400, `Solo hay ${p.cantidad} protegidos`);
  if (orden !== null) {
    const o = await buscarOrden(db, orden, u);
    if (['terminada', 'cerrada', 'cancelada'].includes(o.estado)) fail(409, 'Esa orden ya está terminada');
  }
  const vale = gestiona && !p.dos_personas;
  const r = await db.batch<{ id: number }>([
    exigir(
      db,
      `NOT EXISTS (SELECT 1 FROM autorizaciones_protegido WHERE organizacion_id = ? AND repuesto_id = ?
         AND estado = 'pedida' AND pedido_por = ? AND orden_id IS ?)`,
      ...[org, id, u.id, orden],
    ),
    db
      .prepare(
        `INSERT INTO autorizaciones_protegido (organizacion_id, repuesto_id, orden_id, cantidad, hasta, motivo, estado,
           pedido_por, decidido_por, decidido) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(
        ...[org, id, orden, cantidad, hasta, motivo, vale ? 'vale' : 'pedida', u.id],
        ...[vale ? u.id : null, vale ? nowStamp() : null],
      ),
    auditar(c, {
      ...{ accion: 'almacen.autorizar', modulo: 'almacen', objeto: `repuesto:${id}`, motivo },
      detalle: `${p.codigo}: ${cantidad} ${vale ? 'autorizados' : 'pedidos'}, hasta el ${hasta}${orden === null ? '' : `, orden ${orden}`}`,
    }),
    ...(vale
      ? []
      : sentenciasNotificar(db, {
          ...{ para: 'almacen.gestionar', organizacion: org, salvo: u.id, tipo: 'material' },
          texto: `${u.nombre} pide gastar ${cantidad} de lo protegido de ${p.codigo}`,
          enlace: '/almacen/protegido',
        })),
  ]);
  return reply<'postAlmacenProtegidoAutorizaciones'>(c, { id: r[1]!.results[0]!.id, vale }, 201);
});

async function laSuya(db: D1Database, u: SessionUser, id: number) {
  return (
    (await db
      .prepare(`${AUTORIZACIONES} WHERE x.id = ? AND x.organizacion_id = ?`)
      .bind(id, orgDe(u))
      .first<Autorizacion>()) ?? fail(404, 'Esa autorización no existe')
  );
}

protegido.post('/protegido/autorizaciones/:id/decision', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const org = orgDe(u);
  const a = await laSuya(db, u, param(c));
  const b = await readOpBody<'postAlmacenProtegidoAutorizacionesByIdDecision'>(c);
  const respuesta = b.vale ? optionalText(b.respuesta, 300) : text(b.respuesta, 'por qué no', 300);
  if (a.estado !== 'pedida') fail(409, 'Ya está decidida');
  const p = await proteccionDe(db, org, a.repuesto_id);
  if (b.vale && p?.dos_personas && a.pedido_por_id === u.id)
    fail(403, 'Este repuesto pide dos personas: la tiene que dar por buena otra');
  if (b.vale && a.hasta < (await hoyEn(db, org))) fail(409, 'Era hasta un día que ya ha pasado: que la pida otra vez');
  await db.batch([
    exigir(db, "(SELECT estado FROM autorizaciones_protegido WHERE id = ?) = 'pedida'", a.id),
    db
      .prepare(
        'UPDATE autorizaciones_protegido SET estado = ?, decidido_por = ?, decidido = ?, respuesta = ? WHERE id = ?',
      )
      .bind(b.vale ? 'vale' : 'rechazada', u.id, nowStamp(), respuesta, a.id),
    auditar(c, {
      ...{ accion: 'almacen.autorizar', modulo: 'almacen', objeto: `repuesto:${a.repuesto_id}`, motivo: respuesta },
      detalle: `${a.repuesto}: ${a.cantidad} ${b.vale ? 'autorizados' : 'no autorizados'}`,
    }),
    ...(a.pedido_por_id === null
      ? []
      : sentenciasNotificar(db, {
          ...{ para: [a.pedido_por_id], salvo: u.id, tipo: 'material' },
          texto: b.vale
            ? `Ya puedes usar ${a.cantidad} de ${a.repuesto}, hasta el ${a.hasta.split('-').reverse().join('/')}`
            : `No te han dado permiso para ${a.repuesto}: ${respuesta}`,
          enlace: a.orden_id === null ? '/almacen/protegido' : `/ordenes/${a.orden_id}`,
        })),
  ]);
  return reply<'postAlmacenProtegidoAutorizacionesByIdDecision'>(c, { ok: true });
});

/** Deja de valer. Lo que ya se sacó con ella se queda como está. */
protegido.post('/protegido/autorizaciones/:id/retirar', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const a = await laSuya(db, u, param(c));
  const b = await readOpBody<'postAlmacenProtegidoAutorizacionesByIdRetirar'>(c);
  const motivo = text(b.motivo, 'por qué', 300);
  if (a.estado !== 'vale') fail(409, 'Solo se retira una que vale');
  await db.batch([
    exigir(db, "(SELECT estado FROM autorizaciones_protegido WHERE id = ?) = 'vale'", a.id),
    db
      .prepare(
        "UPDATE autorizaciones_protegido SET estado = 'retirada', decidido_por = ?, decidido = ?, respuesta = ? WHERE id = ?",
      )
      .bind(u.id, nowStamp(), motivo, a.id),
    auditar(c, {
      ...{ accion: 'almacen.autorizar', modulo: 'almacen', objeto: `repuesto:${a.repuesto_id}`, motivo },
      detalle: `${a.repuesto}: autorización retirada, quedaban ${queda(a)}`,
    }),
  ]);
  return reply<'postAlmacenProtegidoAutorizacionesByIdRetirar'>(c, { ok: true });
});
