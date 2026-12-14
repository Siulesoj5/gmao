import type { OpResponse } from '../../../shared/contract.ts';
import { fail } from '../../../shared/errors.ts';

export type Activo = OpResponse<'getActivosById'>;

const COLUMNAS = `a.id, a.codigo, a.nombre, a.clase_id, c.nombre AS clase, a.fabricante, a.modelo, a.anio, a.ubicacion,
  a.criticidad, a.estado, a.horas_uso, a.notas,
  (SELECT COUNT(*) FROM ordenes o WHERE o.activo_id = a.id AND o.estado NOT IN ('cerrada', 'cancelada')) AS ordenes_abiertas`;

export async function listarActivos(db: D1Database): Promise<Activo[]> {
  const { results } = await db
    .prepare(`SELECT ${COLUMNAS} FROM activos a LEFT JOIN tax_clases c ON c.id = a.clase_id ORDER BY a.codigo`)
    .all<Activo>();
  return results;
}

export async function buscarActivo(db: D1Database, id: number): Promise<Activo> {
  return (
    (await db
      .prepare(`SELECT ${COLUMNAS} FROM activos a LEFT JOIN tax_clases c ON c.id = a.clase_id WHERE a.id = ?`)
      .bind(id)
      .first<Activo>()) ?? fail(404, 'Ese activo no existe')
  );
}

export async function activoPorCodigo(db: D1Database, codigo: string): Promise<Activo> {
  return (
    (await db
      .prepare(`SELECT ${COLUMNAS} FROM activos a LEFT JOIN tax_clases c ON c.id = a.clase_id WHERE a.codigo = ?`)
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
