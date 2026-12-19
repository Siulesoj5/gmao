import { Hono } from 'hono';
import type { AppEnv } from '../../../env.ts';
import { conPermiso, requirePermiso } from '../../../shared/acceso.ts';
import { type OpResponse, readOpBody, reply } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';
import { codigoMaestro, flag, oneOf, optionalNumber, optionalText, param, text } from '../../../shared/http.ts';
import { repetido } from '../../maestros/domain/normalizar.ts';
import { limpiarNif, nifValido } from '../domain/nif.ts';
import { estadisticasPedidos, type PedidoParaEstadistica } from '../domain/estadisticas.ts';

type Proveedor = OpResponse<'getProveedoresById'>;

export const TIPOS_PROVEEDOR = ['repuestos', 'servicio_tecnico', 'fabricante', 'subcontrata', 'otros'] as const;

/** Tabla maestra de proveedores y sus estadísticas. Se monta en /api/proveedores. */
export const proveedores = new Hono<AppEnv>();
proveedores.use('*', conPermiso('proveedores.ver'));

const COLUMNAS = `p.id, p.codigo, p.nombre, p.nif, p.tipo, p.contacto, p.telefono, p.email, p.web, p.direccion,
  p.plazo_entrega_dias, p.homologado, p.notas, p.activo,
  (SELECT COUNT(*) FROM pedidos x WHERE x.proveedor_id = p.id AND x.estado NOT IN ('borrador', 'cancelado')) AS pedidos,
  (SELECT COUNT(*) FROM repuestos r WHERE r.proveedor_id = p.id) AS repuestos,
  (SELECT COUNT(*) FROM ordenes o WHERE o.proveedor_id = p.id) AS intervenciones`;

proveedores.get('/', async (c) => {
  const { results } = await c.env.DB.prepare(`SELECT ${COLUMNAS} FROM proveedores p ORDER BY p.nombre`).all<
    OpResponse<'getProveedores'>[number]
  >();
  return reply<'getProveedores'>(c, results);
});

/** Un proveedor con sus estadísticas: pedidos, plazo real, entregas a tiempo, incidencias y trabajos en órdenes. */
proveedores.get('/:id', async (c) => {
  const id = param(c);
  const db = c.env.DB;
  const p =
    (await db
      .prepare(`SELECT ${COLUMNAS} FROM proveedores p WHERE p.id = ?`)
      .bind(id)
      .first<Omit<Proveedor, 'estadisticas'>>()) ?? fail(404, 'Ese proveedor no existe');
  const [pedidos, trabajos, consumo] = await Promise.all([
    db
      .prepare(
        `SELECT x.estado, x.fecha_pedido, x.fecha_prevista, x.fecha_recepcion, x.incidencia,
           COALESCE((SELECT SUM(l.cantidad * l.precio) FROM pedido_lineas l WHERE l.pedido_id = x.id), 0) AS importe
         FROM pedidos x WHERE x.proveedor_id = ?`,
      )
      .bind(id)
      .all<PedidoParaEstadistica>(),
    // Reincidencias: otra avería del mismo elemento en la misma máquina en los 30 días siguientes a su trabajo.
    db
      .prepare(
        `SELECT COUNT(*) AS n, COALESCE(SUM(o.coste_externo), 0) AS coste, COALESCE(SUM(o.horas_parada), 0) AS parada,
           COALESCE(SUM(EXISTS (
             SELECT 1 FROM ordenes r WHERE r.activo_id = o.activo_id AND r.elemento_id = o.elemento_id
               AND r.tipo = 'correctiva' AND r.id != o.id AND r.estado != 'cancelada'
               AND r.creada > o.fin AND julianday(r.creada) - julianday(o.fin) <= 30)), 0) AS reincidencias
         FROM ordenes o WHERE o.proveedor_id = ? AND o.estado IN ('terminada', 'cerrada')`,
      )
      .bind(id)
      .first<{ n: number; coste: number; parada: number; reincidencias: number }>(),
    db
      .prepare(
        `SELECT COALESCE(SUM(-m.cantidad * m.precio), 0) AS importe FROM movimientos m
         JOIN repuestos r ON r.id = m.repuesto_id
         WHERE r.proveedor_id = ? AND m.tipo IN ('salida', 'devolucion') AND m.creado >= datetime('now', '-365 days')`,
      )
      .bind(id)
      .first<{ importe: number }>(),
  ]);
  return reply<'getProveedoresById'>(c, {
    ...p,
    estadisticas: {
      ...estadisticasPedidos(pedidos.results),
      intervenciones_terminadas: trabajos!.n,
      coste_intervenciones: Math.round(trabajos!.coste * 100) / 100,
      horas_parada_intervenciones: trabajos!.parada,
      reincidencias_30_dias: trabajos!.reincidencias,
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
  const email = optionalText(b.email, 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'El email no es válido');
  const web = optionalText(b.web, 200);
  if (web && !/^https?:\/\/\S+$/.test(web)) fail(400, 'La web tiene que empezar por http:// o https://');
  return {
    codigo: codigoMaestro(b.codigo),
    nombre: text(b.nombre, 'el nombre', 160),
    nif: comprobarNif(optionalText(b.nif, 20)),
    tipo: oneOf(b.tipo ?? 'repuestos', TIPOS_PROVEEDOR, 'Tipo de proveedor'),
    contacto: optionalText(b.contacto, 120),
    telefono: optionalText(b.telefono, 40),
    email,
    web,
    direccion: optionalText(b.direccion, 300),
    plazo_entrega_dias: optionalNumber(b.plazo_entrega_dias, 'Plazo de entrega', 0, 365),
    homologado: flag(b.homologado, true),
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
  f.notas,
  f.activo,
];

proveedores.post('/', async (c) => {
  requirePermiso(c, 'maestros.gestionar');
  const f = campos(await readOpBody<'postProveedores'>(c));
  await comprobarUnico(c.env.DB, f);
  const fila = await c.env.DB.prepare(
    `INSERT INTO proveedores (codigo, nombre, nif, tipo, contacto, telefono, email, web, direccion, plazo_entrega_dias,
       homologado, notas, activo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
  )
    .bind(...VALORES(f))
    .first<{ id: number }>();
  return reply<'postProveedores'>(c, { id: fila!.id }, 201);
});

proveedores.put('/:id', async (c) => {
  requirePermiso(c, 'maestros.gestionar');
  const id = param(c);
  const f = campos(await readOpBody<'putProveedoresById'>(c));
  await comprobarUnico(c.env.DB, f, id);
  const r = await c.env.DB.prepare(
    `UPDATE proveedores SET codigo = ?, nombre = ?, nif = ?, tipo = ?, contacto = ?, telefono = ?, email = ?, web = ?,
       direccion = ?, plazo_entrega_dias = ?, homologado = ?, notas = ?, activo = ? WHERE id = ?`,
  )
    .bind(...VALORES(f), id)
    .run();
  if (!r.meta.changes) fail(404, 'Ese proveedor no existe');
  return reply<'putProveedoresById'>(c, { ok: true });
});

/** Comprueba que un proveedor existe. */
export async function comprobarProveedor(db: D1Database, id: number | null): Promise<void> {
  if (id !== null && !(await db.prepare('SELECT 1 FROM proveedores WHERE id = ?').bind(id).first())) {
    fail(400, 'Ese proveedor no existe');
  }
}
