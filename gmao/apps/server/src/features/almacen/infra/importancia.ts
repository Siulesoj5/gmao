import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { enPrueba, filtroActivos, orgDe, requireCatalogoComun, requirePermiso, tiene } from '../../../shared/acceso.ts';
import { auditar } from '../../../shared/auditoria.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { nowStamp, oneOf, optionalId, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { exigir } from '../../../shared/simultaneo.ts';
import type { SessionUser } from '../../../shared/user.ts';
import type { Notificacion } from '../../notificaciones/infra/notificar.ts';
import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { laMayor, MESES, type Nivel, nivelDe, PLAZOS, recomendar, SI_FALLA } from '../domain/importancia.ts';
import { sinJuntar } from './stock.ts';

/**
 * Cuánto importa cada repuesto en cada máquina en la que va (ADR 0207). Un técnico lo propone y quien lleva el almacén
 * lo da por bueno. De ahí sale lo que se recomienda, pero nada de la ficha cambia solo. Se monta en /api/almacen.
 */
export const importancia = new Hono<AppEnv>();

type Maquina = OpResponse<'getAlmacenRepuestosByIdImportancia'>['maquinas'][number];
type Vista = NonNullable<Maquina['vale']>;
type FilaLista = OpResponse<'getAlmacenImportancia'>[number];

/** La última que vale de cada repuesto en cada máquina. */
const VIGENTES = `SELECT max(id) AS id FROM repuesto_importancias WHERE estado = 'vale' GROUP BY repuesto_id, activo_id`;
const hoy = () => nowStamp().slice(0, 10);

/** De un repuesto, las máquinas en las que va (también las que no se ven, marcadas) y lo que vale de cada una. */
async function lasDe(db: D1Database, u: SessionUser, id: number) {
  const [maquinas, hechas] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT a.id AS activo_id, a.codigo, a.nombre, a.criticidad, ra.cantidad, (${filtroActivos(u)}) AS se_ve
         FROM repuestos_activos ra JOIN activos a ON a.id = ra.activo_id
         WHERE ra.repuesto_id = ? AND a.estado <> 'baja' ORDER BY a.codigo`,
      )
      .bind(id),
    db
      .prepare(
        `SELECT x.id, x.activo_id, x.si_falla, x.peligro, x.apano, x.plazo, x.maquina, x.nivel, x.porque, x.estado,
           x.revisar, x.creado, p.nombre AS usuario, d.nombre AS decidido_por, x.decidido, x.motivo
         FROM repuesto_importancias x LEFT JOIN usuarios p ON p.id = x.usuario_id
           LEFT JOIN usuarios d ON d.id = x.decidido_por
         WHERE x.repuesto_id = ? ORDER BY x.id DESC`,
      )
      .bind(id),
  ]);
  const vistas = (
    hechas!.results as (Omit<Vista, 'peligro' | 'apano'> & Record<'peligro' | 'apano' | 'activo_id', number>)[]
  ).map(({ activo_id, peligro, apano, ...x }) => ({
    de: activo_id,
    x: { ...x, peligro: Boolean(peligro), apano: Boolean(apano) },
  }));
  return (maquinas!.results as (Omit<Maquina, 'vale' | 'propuesta' | 'antes'> & { se_ve: number })[]).map((m) => {
    const suyas = vistas.filter((v) => v.de === m.activo_id).map((v) => v.x);
    const vale = suyas.find((v) => v.estado === 'vale') ?? null;
    const propuesta = suyas.find((v) => v.estado === 'propuesta') ?? null;
    return { ...m, vale, propuesta, antes: suyas.filter((v) => v !== vale && v !== propuesta).slice(0, 20) };
  });
}

const resumen = (maquinas: { cantidad: number; vale: { nivel: string } | null }[]) => {
  const vigentes = maquinas.flatMap((m) => (m.vale ? [{ nivel: m.vale.nivel as Nivel, cantidad: m.cantidad }] : []));
  return { nivel: laMayor(vigentes.map((v) => v.nivel)), ...recomendar(vigentes) };
};

importancia.get('/importancia', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const [van, valen, propuestas] = await db.batch<Record<string, unknown>>([
    db.prepare(
      `SELECT r.id, r.codigo, r.descripcion, r.unidad, r.critico, r.stock_critico, ra.activo_id, ra.cantidad
       FROM repuestos_activos ra JOIN activos a ON a.id = ra.activo_id JOIN repuestos r ON r.id = ra.repuesto_id
       WHERE r.activo = 1 AND a.estado <> 'baja' AND ${filtroActivos(u)} ORDER BY r.codigo`,
    ),
    db.prepare(
      `SELECT x.repuesto_id, x.activo_id, x.nivel, x.revisar FROM repuesto_importancias x
       WHERE x.id IN (${VIGENTES})`,
    ),
    db.prepare("SELECT repuesto_id, activo_id FROM repuesto_importancias WHERE estado = 'propuesta'"),
  ]);
  const clave = (x: { repuesto_id: number; activo_id: number }) => `${x.repuesto_id}-${x.activo_id}`;
  type Par = { repuesto_id: number; activo_id: number };
  const vale = new Map(
    (valen!.results as (Par & { nivel: Nivel; revisar: string | null })[]).map((x) => [clave(x), x] as const),
  );
  const esperan = new Set((propuestas!.results as Par[]).map(clave));
  const filas = new Map<number, { f: FilaLista; maquinas: { cantidad: number; vale: { nivel: Nivel } | null }[] }>();
  for (const x of van!.results as (Omit<FilaLista, 'critico'> & {
    critico: number;
    activo_id: number;
    cantidad: number;
  })[]) {
    const k = clave({ repuesto_id: x.id, activo_id: x.activo_id });
    const v = vale.get(k) ?? null;
    const g = filas.get(x.id) ?? {
      f: {
        ...{ id: x.id, codigo: x.codigo, descripcion: x.descripcion, unidad: x.unidad, critico: Boolean(x.critico) },
        ...{ stock_critico: x.stock_critico, nivel: null, recomendado: 0, maquinas: 0, sin_mirar: 0, propuestas: 0 },
        revisar: null,
      },
      maquinas: [],
    };
    filas.set(x.id, g);
    g.maquinas.push({ cantidad: x.cantidad, vale: v });
    g.f.maquinas++;
    if (!v) g.f.sin_mirar++;
    if (esperan.has(k)) g.f.propuestas++;
    if (v?.revisar && (!g.f.revisar || v.revisar < g.f.revisar)) g.f.revisar = v.revisar;
  }
  return reply<'getAlmacenImportancia'>(
    c,
    [...filas.values()].map(({ f, maquinas }) => {
      const { nivel, stock_critico } = resumen(maquinas);
      return { ...f, nivel, recomendado: stock_critico };
    }),
  );
});

importancia.get('/repuestos/:id/importancia', async (c) => {
  const db = c.env.DB;
  const u = c.get('user');
  const id = param(c);
  const r =
    (await db
      .prepare('SELECT critico, stock_critico FROM repuestos WHERE id = ?')
      .bind(id)
      .first<{ critico: number; stock_critico: number }>()) ?? fail(404, 'Ese repuesto no existe');
  // La del repuesto cuenta todas; de las que no se ven no se dice cuáles son.
  const todas = await lasDe(db, u, id);
  const { nivel, critico, stock_critico } = resumen(todas);
  const comun = !enPrueba(u) && !u.derecho.ficticia;
  return reply<'getAlmacenRepuestosByIdImportancia'>(c, {
    ...{ nivel, critico: Boolean(r.critico), stock_critico: r.stock_critico },
    recomendado: nivel ? { critico, stock_critico, meses: MESES[nivel] } : null,
    maquinas: todas.flatMap(({ se_ve, ...m }) => (se_ve ? [m] : [])),
    otras: todas.filter((m) => !m.se_ve).length,
    puede_proponer: tiene(u, 'almacen.gestionar') || tiene(u, 'almacen.consumir'),
    puede_decidir: tiene(u, 'almacen.gestionar'),
    puede_aplicar: comun && tiene(u, 'almacen.gestionar'),
  });
});

const fechaRevisar = (nivel: Nivel) => `+${MESES[nivel]} months`;

/** Quien lleva el almacén lo deja puesto; un técnico lo propone. */
importancia.post('/repuestos/:id/importancia', async (c) => {
  const u = c.get('user');
  const directa = tiene(u, 'almacen.gestionar');
  if (!directa) requirePermiso(c, 'almacen.consumir');
  const db = c.env.DB;
  const id = param(c);
  const b = await readOpBody<'postAlmacenRepuestosByIdImportancia'>(c);
  const activo = optionalId(b.activo_id, 'Máquina') ?? fail(400, 'Falta la máquina');
  await sinJuntar(db, id);
  const m =
    (await db
      .prepare(
        `SELECT a.codigo, a.criticidad, r.codigo AS repuesto FROM repuestos_activos ra
           JOIN activos a ON a.id = ra.activo_id JOIN repuestos r ON r.id = ra.repuesto_id
         WHERE ra.repuesto_id = ? AND ra.activo_id = ? AND a.estado <> 'baja' AND ${filtroActivos(u)}`,
      )
      .bind(id, activo)
      .first<{ codigo: string; criticidad: 'A' | 'B' | 'C'; repuesto: string }>()) ??
    fail(404, 'Ese repuesto no va en esa máquina');
  const r = {
    si_falla: oneOf(b.si_falla, SI_FALLA, 'Qué pasa si falla'),
    peligro: b.peligro === true,
    apano: b.apano === true,
    plazo: oneOf(b.plazo, PLAZOS, 'Cuánto tarda en llegar'),
    maquina: m.criticidad,
  };
  const porque = optionalText(b.porque, 500);
  const nivel = nivelDe(r);
  const ahora = nowStamp();
  await db.batch([
    // La propuesta que hubiera sin contestar deja paso a esta.
    db
      .prepare(
        `UPDATE repuesto_importancias SET estado = 'rechazada', motivo = 'Se volvió a mirar', decidido = ?, decidido_por = ?
         WHERE repuesto_id = ? AND activo_id = ? AND estado = 'propuesta'`,
      )
      .bind(ahora, u.id, id, activo),
    db
      .prepare(
        `INSERT INTO repuesto_importancias (repuesto_id, activo_id, si_falla, peligro, apano, plazo, maquina, nivel, porque,
           estado, revisar, usuario_id, decidido_por, decidido)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${directa ? 'date(?, ?)' : 'NULL'}, ?, ?, ?)`,
      )
      .bind(
        ...[id, activo, r.si_falla, Number(r.peligro), Number(r.apano), r.plazo, r.maquina, nivel, porque],
        ...(directa ? ['vale', hoy(), fechaRevisar(nivel), u.id, u.id, ahora] : ['propuesta', u.id, null, null]),
      ),
    ...(directa
      ? []
      : sentenciasNotificar(db, {
          ...{ para: 'almacen.gestionar' as const, organizacion: orgDe(u), salvo: u.id, tipo: 'material' as const },
          texto: `${u.nombre} propone que ${m.repuesto} tenga importancia ${nivel} en ${m.codigo}`,
          enlace: `/almacen/${id}`,
        })),
    auditar(c, {
      ...{ accion: 'repuesto.importancia', modulo: 'almacen', objeto: `repuesto:${id}` },
      detalle: `${m.repuesto} en ${m.codigo}: ${nivel}${directa ? '' : ' (propuesta)'}`,
    }),
  ]);
  return reply<'postAlmacenRepuestosByIdImportancia'>(c, { nivel }, 201);
});

importancia.post('/importancia/:id/decision', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  const db = c.env.DB;
  const u = c.get('user');
  const id = param(c);
  const x =
    (await db
      .prepare(
        `SELECT x.estado, x.nivel, x.usuario_id, x.repuesto_id, r.codigo AS repuesto, a.codigo FROM repuesto_importancias x
           JOIN repuestos r ON r.id = x.repuesto_id JOIN activos a ON a.id = x.activo_id
         WHERE x.id = ? AND ${filtroActivos(u)}`,
      )
      .bind(id)
      .first<{
        estado: string;
        nivel: Nivel;
        usuario_id: number | null;
        repuesto_id: number;
        repuesto: string;
        codigo: string;
      }>()) ?? fail(404, 'Esa propuesta no existe');
  const b = await readOpBody<'postAlmacenImportanciaByIdDecision'>(c);
  if (x.estado !== 'propuesta') fail(409, 'Ya está contestada');
  const vale = b.vale === true;
  const motivo = vale ? optionalText(b.motivo, 300) : text(b.motivo, 'por qué', 300);
  await db.batch([
    exigir(db, "(SELECT estado FROM repuesto_importancias WHERE id = ?) = 'propuesta'", id),
    db
      .prepare(
        `UPDATE repuesto_importancias SET estado = ?1, motivo = ?2, decidido = ?3, decidido_por = ?4,
           revisar = CASE WHEN ?1 = 'vale' THEN date(?5, ?6) END WHERE id = ?7`,
      )
      .bind(vale ? 'vale' : 'rechazada', motivo, nowStamp(), u.id, hoy(), fechaRevisar(x.nivel), id),
    ...(x.usuario_id && x.usuario_id !== u.id
      ? sentenciasNotificar(db, {
          ...{ para: [x.usuario_id], organizacion: orgDe(u), tipo: 'material' as const },
          texto: `${vale ? 'Dan por buena' : 'No aceptan'} la importancia que propusiste para ${x.repuesto} en ${x.codigo}${motivo ? `: ${motivo}` : ''}`,
          enlace: `/almacen/${x.repuesto_id}`,
        })
      : []),
    auditar(c, {
      ...{ accion: 'repuesto.importancia', modulo: 'almacen', objeto: `repuesto:${x.repuesto_id}`, motivo },
      detalle: `${x.repuesto} en ${x.codigo}: ${x.nivel}, ${vale ? 'dada por buena' : 'no aceptada'}`,
    }),
  ]);
  return reply<'postAlmacenImportanciaByIdDecision'>(c, { ok: true });
});

/** Poner en la ficha lo recomendado, o la cantidad que se decida. */
importancia.post('/repuestos/:id/importancia/aplicar', async (c) => {
  requirePermiso(c, 'almacen.gestionar');
  requireCatalogoComun(c);
  const db = c.env.DB;
  const id = param(c);
  const antes =
    (await db
      .prepare('SELECT codigo, critico, stock_critico FROM repuestos WHERE id = ?')
      .bind(id)
      .first<{ codigo: string; critico: number; stock_critico: number }>()) ?? fail(404, 'Ese repuesto no existe');
  await sinJuntar(db, id);
  const b = await readOpBody<'postAlmacenRepuestosByIdImportanciaAplicar'>(c);
  const stock = optionalNumber(b.stock_critico, 'Stock crítico', 0, 1_000_000) ?? 0;
  const critico = b.critico === true;
  await db.batch([
    db.prepare('UPDATE repuestos SET critico = ?, stock_critico = ? WHERE id = ?').bind(Number(critico), stock, id),
    auditar(c, {
      ...{ accion: 'repuesto.importancia', modulo: 'almacen', objeto: `repuesto:${id}` },
      detalle: `${antes.codigo}: ${critico ? 'crítico' : 'no crítico'}, stock crítico de ${antes.stock_critico} a ${stock}`,
    }),
  ]);
  return reply<'postAlmacenRepuestosByIdImportanciaAplicar'>(c, { ok: true });
});

/** Una vez al mes, cuántos repuestos toca volver a mirar. */
export async function avisosDeImportancia(db: D1Database, dia: string): Promise<Notificacion[]> {
  const { results } = await db
    .prepare(
      `SELECT a.organizacion_id AS org, COUNT(DISTINCT x.repuesto_id) AS n FROM repuesto_importancias x
         JOIN repuestos_activos ra ON ra.repuesto_id = x.repuesto_id AND ra.activo_id = x.activo_id
         JOIN activos a ON a.id = x.activo_id JOIN repuestos r ON r.id = x.repuesto_id
       WHERE x.id IN (${VIGENTES}) AND x.revisar <= ? AND a.estado <> 'baja' AND r.activo = 1
       GROUP BY a.organizacion_id`,
    )
    .bind(dia)
    .all<{ org: number; n: number }>();
  return results.map((x) => ({
    ...{ para: 'almacen.gestionar' as const, organizacion: x.org, tipo: 'material' as const },
    texto:
      x.n === 1
        ? 'Toca volver a mirar cuánto importa un repuesto'
        : `Toca volver a mirar cuánto importan ${x.n} repuestos`,
    ...{ enlace: '/almacen/importancia', clave: `importancia:${x.org}:${dia.slice(0, 7)}` },
  }));
}
