import type { OpResponse } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';

export type Activo = OpResponse<'getActivosById'>;

/** La ruta completa de cada ubicación («Nave 1 › Torneado»), para enseñarla junto a la máquina. */
const RUTAS = `WITH RECURSIVE ru (id, ruta) AS (
  SELECT id, nombre FROM ubicaciones WHERE padre_id IS NULL
  UNION ALL SELECT u.id, ru.ruta || ' › ' || u.nombre FROM ubicaciones u JOIN ru ON u.padre_id = ru.id)`;

const COLUMNAS = `a.id, a.codigo, a.nombre, a.clase_id, c.nombre AS clase, a.fabricante, a.modelo, a.anio, a.ubicacion_id,
  COALESCE(ru.ruta, '') AS ubicacion, a.criticidad, a.estado, a.horas_uso, a.notas, a.numero_serie,
  a.fecha_puesta_servicio, a.garantia_hasta, a.proveedor_id, pr.nombre AS proveedor, a.valor_reposicion,
  a.ciclo_ideal_s, a.consignacion, a.epis,
  (SELECT COUNT(*) FROM ordenes o WHERE o.activo_id = a.id AND o.estado NOT IN ('cerrada', 'cancelada')) AS ordenes_abiertas`;

const DESDE = `FROM activos a LEFT JOIN tax_clases c ON c.id = a.clase_id LEFT JOIN ru ON ru.id = a.ubicacion_id
  LEFT JOIN proveedores pr ON pr.id = a.proveedor_id`;

export async function listarActivos(db: D1Database): Promise<Activo[]> {
  const { results } = await db.prepare(`${RUTAS} SELECT ${COLUMNAS} ${DESDE} ORDER BY a.codigo`).all<Activo>();
  return results;
}

export async function buscarActivo(db: D1Database, id: number): Promise<Activo> {
  return (
    (await db.prepare(`${RUTAS} SELECT ${COLUMNAS} ${DESDE} WHERE a.id = ?`).bind(id).first<Activo>()) ??
    fail(404, 'Ese activo no existe')
  );
}

export async function activoPorCodigo(db: D1Database, codigo: string): Promise<Activo> {
  return (
    (await db
      .prepare(`${RUTAS} SELECT ${COLUMNAS} ${DESDE} WHERE a.codigo = ?`)
      .bind(codigo.toUpperCase())
      .first<Activo>()) ?? fail(404, 'No hay ningún activo con ese código')
  );
}

export async function codigoLibre(db: D1Database, codigo: string, id = 0): Promise<void> {
  if (await db.prepare('SELECT 1 FROM activos WHERE codigo = ? AND id != ?').bind(codigo, id).first()) {
    fail(409, `Ya hay un activo con el código ${codigo}`);
  }
}

export async function claseExiste(db: D1Database, claseId: number | null): Promise<void> {
  if (claseId !== null && !(await db.prepare('SELECT 1 FROM tax_clases WHERE id = ?').bind(claseId).first())) {
    fail(400, 'Esa clase de equipo no existe');
  }
}

export async function ubicacionExiste(db: D1Database, id: number | null): Promise<void> {
  if (id !== null && !(await db.prepare('SELECT 1 FROM ubicaciones WHERE id = ?').bind(id).first())) {
    fail(400, 'Esa ubicación no existe: elígela de la lista');
  }
}
