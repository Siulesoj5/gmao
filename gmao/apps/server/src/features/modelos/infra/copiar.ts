import { guardarComoEstaba, guardarVersion } from '../../activos/infra/versiones-piezas.ts';
import { orgDe, tiene } from '../../../shared/acceso.ts';
import { fail } from '../../../shared/errors.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { conAprobacion } from '../../preventivo/infra/versiones.ts';
import { sentenciasNuevos } from './plantillas.ts';

/** El modelo que se elige para una máquina: existe y está en uso, o es el que ya tenía (`actual`). */
export async function modeloDe(db: D1Database, id: number | null, actual: number | null = null) {
  if (id === null) return null;
  return (
    (await db
      .prepare('SELECT id, fabricante, nombre, clase_id FROM modelos_maquina WHERE id = ? AND (activo = 1 OR id = ?)')
      .bind(id, actual)
      .first<{ id: number; fabricante: string; nombre: string; clase_id: number }>()) ??
    fail(400, 'Ese modelo no existe o está dado de baja')
  );
}

/**
 * Pone en una máquina los repuestos y los planes de su modelo que todavía no tiene. No cambia ni quita los que ya
 * están. Los planes cuentan desde hoy y desde las horas que lleva la máquina. Solo copia lo que la persona podría poner
 * a mano (`almacen.gestionar`, `preventivo.gestionar`) y de los módulos activados.
 */
export async function copiarModelo(
  db: D1Database,
  activoId: number,
  u: SessionUser,
): Promise<{ repuestos: number; planes: number }> {
  const conRepuestos = u.modulos.almacen && tiene(u, 'almacen.gestionar');
  const conPlanes = u.modulos.preventivo && tiene(u, 'preventivo.gestionar');
  const { results: plantillas } = conPlanes
    ? await db
        .prepare(
          `SELECT a.id AS activo_id, t.id AS plantilla_id FROM modelo_planes t JOIN activos a ON a.modelo_id = t.modelo_id
           WHERE a.id = ? ORDER BY t.id`,
        )
        .bind(activoId)
        .all<{ activo_id: number; plantilla_id: number }>()
    : { results: [] };
  const [, repuestos, , planes] = await db.batch([
    guardarComoEstaba(db, [activoId]),
    db
      .prepare(
        `INSERT OR IGNORE INTO repuestos_activos (repuesto_id, activo_id, cantidad)
         SELECT x.repuesto_id, a.id, x.cantidad FROM modelo_repuestos x JOIN activos a ON a.modelo_id = x.modelo_id
         WHERE a.id = ? AND ? = 1`,
      )
      .bind(activoId, conRepuestos ? 1 : 0),
    guardarVersion(db, [activoId], {
      ...{ desde: new Date().toISOString().slice(0, 10), motivo: 'Los de su modelo', usuario: u.id },
    }),
    ...sentenciasNuevos(db, plantillas, u.id, plantillas.length > 0 && (await conAprobacion(db, orgDe(u)))),
  ]);
  return { repuestos: repuestos?.meta.changes ?? 0, planes: planes?.meta.changes ?? 0 };
}
