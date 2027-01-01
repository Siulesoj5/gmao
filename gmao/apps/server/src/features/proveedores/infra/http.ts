import { Hono } from 'hono';
import { codigoDeAlta } from '../../maestros/infra/codigos.ts';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, orgDe, requirePermiso } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import {
  codigoMaestro,
  flag,
  nowStamp,
  oneOf,
  optionalDate,
  optionalEmail,
  optionalInteger,
  optionalNumber,
  optionalPhone,
  optionalText,
  param,
  text,
} from '../../../shared/http.ts';
import { cumplidos, type Tiempos } from '../../servicios/domain/tiempos.ts';
import { homologacionVigente } from '../domain/homologacion.ts';
import { repetido } from '../../maestros/domain/normalizar.ts';
import { CON_LOS_SUYOS, juntadosDe } from './repetidos.ts';
import { limpiarNif, nifValido } from '../domain/nif.ts';
import { estadisticasPedidos, type PedidoParaEstadistica } from '../domain/estadisticas.ts';

type Proveedor = OpResponse<'getProveedoresById'>;

export const TIPOS_PROVEEDOR = ['repuestos', 'servicio_tecnico', 'fabricante', 'subcontrata', 'otros'] as const;

/**
 * Tabla maestra de proveedores (común a todas las organizaciones), con su homologación y las estadísticas de la
 * organización en la que se trabaja. Se monta en /api/proveedores.
 */
export const proveedores = new Hono<AppEnv>();
proveedores.use('*', conPermiso('proveedores.ver'));

const columnas = (org: number) => `p.id, p.codigo, p.nombre, p.nif, p.tipo, p.contacto, p.telefono, p.email, p.web,
  p.direccion, p.plazo_entrega_dias, p.pedido_minimo, p.homologado, p.homologado_hasta, p.alcance_homologacion, p.notas, p.activo,
  (SELECT COUNT(*) FROM pedidos x WHERE x.proveedor_id = p.id AND x.organizacion_id = ${org}
     AND x.estado NOT IN ('borrador', 'cancelado')) AS pedidos,
  (SELECT COUNT(*) FROM repuestos r WHERE r.proveedor_id = p.id) AS repuestos,
  (SELECT COUNT(*) FROM ordenes o JOIN activos a ON a.id = o.activo_id
     WHERE o.proveedor_id = p.id AND a.organizacion_id = ${org}) AS intervenciones`;

type FilaSinVigencia = Omit<OpResponse<'getProveedores'>[number], 'homologacion_vigente'>;
const conVigencia = <T extends FilaSinVigencia>(p: T) => ({
  ...p,
  homologacion_vigente: homologacionVigente(p, new Date().toISOString().slice(0, 10)),
});

proveedores.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT ${columnas(orgDe(c.get('user')))} FROM proveedores p ORDER BY p.nombre`,
  ).all<FilaSinVigencia>();
  return reply<'getProveedores'>(c, results.map(conVigencia));
});

/** Un proveedor con sus estadísticas: pedidos, plazo real, entregas a tiempo, incidencias y trabajos en órdenes. */
proveedores.get('/:id', async (c) => {
  const id = param(c);
  const db = c.env.DB;
  const org = orgDe(c.get('user'));
  const p =
    (await db
      .prepare(`SELECT ${columnas(org)} FROM proveedores p WHERE p.id = ?`)
      .bind(id)
      .first<Omit<Proveedor, 'estadisticas' | 'homologacion_vigente' | 'juntado_en' | 'juntados'>>()) ??
    fail(404, 'Ese proveedor no existe');
  const [pedidos, trabajos, consumo, tiempos, juntados] = await Promise.all([
    db
      .prepare(
        `SELECT x.estado, x.fecha_pedido, x.fecha_prevista, x.fecha_recepcion, x.incidencia,
           COALESCE((SELECT SUM(l.cantidad * l.precio) FROM pedido_lineas l WHERE l.pedido_id = x.id), 0) AS importe
         FROM pedidos x WHERE x.proveedor_id IN ${CON_LOS_SUYOS} AND x.organizacion_id = ?`,
      )
      .bind(id, org)
      .all<PedidoParaEstadistica>(),
    // Reincidencias: otra avería del mismo elemento en la misma máquina en los 30 días siguientes a su trabajo.
    db
      .prepare(
        `SELECT COUNT(*) AS n, COALESCE(SUM(o.coste_externo), 0) AS coste, COALESCE(SUM(o.horas_parada), 0) AS parada,
           COALESCE(SUM(EXISTS (
             SELECT 1 FROM ordenes r WHERE r.activo_id = o.activo_id AND r.elemento_id = o.elemento_id
               AND r.tipo = 'correctiva' AND r.sigue_a IS NULL AND r.parte_de IS NULL AND r.id != o.id AND r.estado != 'cancelada'
               AND r.creada > o.fin AND julianday(r.creada) - julianday(o.fin) <= 30)), 0) AS reincidencias
         FROM ordenes o JOIN activos a ON a.id = o.activo_id
         WHERE o.proveedor_id IN ${CON_LOS_SUYOS} AND o.estado IN ('terminada', 'cerrada') AND a.organizacion_id = ?`,
      )
      .bind(id, org)
      .first<{ n: number; coste: number; parada: number; reincidencias: number }>(),
    db
      .prepare(
        `SELECT COALESCE(SUM(-m.cantidad * m.precio), 0) AS importe FROM movimientos m
         JOIN repuestos r ON r.id = m.repuesto_id JOIN almacenes al ON al.id = m.almacen_id
         WHERE r.proveedor_id = ? AND al.organizacion_id = ? AND m.tipo IN ('salida', 'devolucion')
           AND m.creado >= datetime('now', '-365 days')`,
      )
      .bind(id, org)
      .first<{ importe: number }>(),
    db
      .prepare(
        `SELECT t.avisado, t.llega, t.resuelve, t.espera_horas, t.horas_llegada, t.horas_solucion
         FROM orden_tiempos_proveedor t JOIN ordenes o ON o.id = t.orden_id JOIN activos a ON a.id = o.activo_id
         LEFT JOIN coberturas x ON x.id = o.cobertura_id
         WHERE COALESCE(x.proveedor_id, o.proveedor_id) IN ${CON_LOS_SUYOS} AND a.organizacion_id = ? AND o.estado <> 'cancelada'`,
      )
      .bind(id, org)
      .all<Tiempos>(),
    juntadosDe(db, id),
  ]);
  return reply<'getProveedoresById'>(c, {
    ...conVigencia(p),
    ...juntados,
    estadisticas: {
      ...estadisticasPedidos(pedidos.results),
      intervenciones_terminadas: trabajos!.n,
      coste_intervenciones: Math.round(trabajos!.coste * 100) / 100,
      horas_parada_intervenciones: trabajos!.parada,
      reincidencias_30_dias: trabajos!.reincidencias,
      compromisos_cumplidos_pct: cumplidos(tiempos.results, nowStamp()),
      consumo_repuestos_12_meses: Math.round(consumo!.importe * 100) / 100,
    },
  });
});

/** El NIF, limpio de espacios y guiones; si la letra o el control no cuadran, 400. */
function comprobarNif(v: string): string {
  if (!nifValido(v)) fail(400, 'El NIF no es válido: revisa la letra o el número');
  return limpiarNif(v);
}

function campos(b: Record<string, unknown>) {
  const email = optionalEmail(b.email, 120);
  const web = optionalText(b.web, 200);
  if (web && !/^https?:\/\/\S+$/.test(web)) fail(400, 'La web tiene que empezar por http:// o https://');
  return {
    codigo: codigoMaestro(b.codigo),
    nombre: text(b.nombre, 'el nombre', 160),
    nif: comprobarNif(optionalText(b.nif, 20)),
    tipo: oneOf(b.tipo ?? 'repuestos', TIPOS_PROVEEDOR, 'Tipo de proveedor'),
    contacto: optionalText(b.contacto, 120),
    telefono: optionalPhone(b.telefono),
    email,
    web,
    direccion: optionalText(b.direccion, 300),
    plazo_entrega_dias: optionalInteger(b.plazo_entrega_dias, 'Plazo de entrega', 0, 365),
    homologado: flag(b.homologado, true),
    homologado_hasta: optionalDate(b.homologado_hasta, 'Homologado hasta'),
    alcance_homologacion: optionalText(b.alcance_homologacion, 300),
    notas: optionalText(b.notas, 2000),
    activo: flag(b.activo, true),
  };
}

/** Ni el código ni el nombre (sin tildes ni mayúsculas) se repiten. */
async function comprobarUnico(db: D1Database, f: { codigo: string; nombre: string }, id = 0): Promise<void> {
  const { results } = await db
    .prepare('SELECT id, codigo, nombre FROM proveedores WHERE id != ?')
    .bind(id)
    .all<{ id: number; codigo: string; nombre: string }>();
  if (results.some((r) => r.codigo.toUpperCase() === f.codigo))
    fail(409, `Ya hay un proveedor con el código ${f.codigo}`);
  const igual = repetido(f.nombre, results);
  if (igual) fail(409, `Ya existe el proveedor «${igual.nombre}» (${igual.codigo})`);
}

/**
 * El pedido mínimo solo se cambia si viene en la petición: así un formulario que aún no lo tiene no lo borra al
 * guardar lo demás.
 */
async function guardarPedidoMinimo(db: D1Database, id: number, b: { pedido_minimo?: number | null }) {
  if (!('pedido_minimo' in b)) return;
  const minimo = optionalNumber(b.pedido_minimo, 'Pedido mínimo', 0, 1_000_000);
  await db.prepare('UPDATE proveedores SET pedido_minimo = ? WHERE id = ?').bind(minimo, id).run();
}

const VALORES = (f: ReturnType<typeof campos>) => [
  f.codigo,
  f.nombre,
  f.nif,
  f.tipo,
  f.contacto,
  f.telefono,
  f.email,
  f.web,
  f.direccion,
  f.plazo_entrega_dias,
  f.homologado,
  f.homologado_hasta,
  f.alcance_homologacion,
  f.notas,
  f.activo,
];

proveedores.post('/', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  const b = await readOpBody<'postProveedores'>(c);
  const cod = await codigoDeAlta(c.env.DB, orgDe(c.get('user')), 'proveedor', b.codigo);
  let f = campos({ ...b, codigo: cod.provisional });
  await comprobarUnico(c.env.DB, f);
  f = await cod.dar(f);
  const fila = await c.env.DB.prepare(
    `INSERT INTO proveedores (codigo, nombre, nif, tipo, contacto, telefono, email, web, direccion, plazo_entrega_dias,
       homologado, homologado_hasta, alcance_homologacion, notas, activo)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
  )
    .bind(...VALORES(f))
    .first<{ id: number }>();
  await guardarPedidoMinimo(c.env.DB, fila!.id, b);
  return reply<'postProveedores'>(c, { id: fila!.id }, 201);
});

proveedores.put('/:id', async (c) => {
  requirePermiso(c, 'catalogos.gestionar');
  const id = param(c);
  const b = await readOpBody<'putProveedoresById'>(c);
  const f = campos(b);
  await comprobarUnico(c.env.DB, f, id);
  const { juntado_en: en } = f.activo ? await juntadosDe(c.env.DB, id) : { juntado_en: null };
  if (en) fail(409, `Se juntó con ${en.nombre}: usa ese`);
  const r = await c.env.DB.prepare(
    `UPDATE proveedores SET codigo = ?, nombre = ?, nif = ?, tipo = ?, contacto = ?, telefono = ?, email = ?, web = ?,
       direccion = ?, plazo_entrega_dias = ?, homologado = ?, homologado_hasta = ?, alcance_homologacion = ?, notas = ?,
       activo = ? WHERE id = ?`,
  )
    .bind(...VALORES(f), id)
    .run();
  if (!r.meta.changes) fail(404, 'Ese proveedor no existe');
  await guardarPedidoMinimo(c.env.DB, id, b);
  return reply<'putProveedoresById'>(c, { ok: true });
});

/**
 * Para encargarle un trabajo externo: el proveedor existe, está activo y su homologación está vigente (aprobado y
 * sin caducar). Ver ISO 9001:2015, apartado 8.4 (control de los procesos, productos y servicios suministrados
 * externamente).
 */
export async function comprobarHomologado(db: D1Database, id: number, hoy: string): Promise<void> {
  const p = await db
    .prepare('SELECT nombre, homologado, homologado_hasta, activo FROM proveedores WHERE id = ?')
    .bind(id)
    .first<{ nombre: string; homologado: 0 | 1; homologado_hasta: string | null; activo: 0 | 1 }>();
  if (!p || !p.activo) fail(400, 'Ese proveedor no existe o está dado de baja');
  if (!homologacionVigente(p, hoy))
    fail(409, `${p.nombre} no está homologado o su homologación ha caducado: no se le pueden encargar trabajos`);
}

/** Comprueba que un proveedor existe. */
export async function comprobarProveedor(db: D1Database, id: number | null): Promise<void> {
  if (id !== null && !(await db.prepare('SELECT 1 FROM proveedores WHERE id = ?').bind(id).first())) {
    fail(400, 'Ese proveedor no existe');
  }
}
