import type { OpResponse } from '../../../shared/contract.ts';
import { cubre, periodo, situacion, type Vigencia } from '../domain/vigencia.ts';

type Detalle = OpResponse<'getOrdenesById'>['cobertura'];

interface Orden {
  id: number;
  activo_id: number;
  creada: string;
}

/**
 * Los contratos y garantías de una orden: lo que se decidió y los que cubrían la máquina el día en que se creó. Cuenta
 * ese día porque lo que se avisó en garantía sigue en garantía aunque se repare después.
 */
export async function coberturaDeOrden(db: D1Database, o: Orden): Promise<Detalle> {
  const dia = o.creada.slice(0, 10);
  const [decidido, posibles, ficha] = await Promise.all([
    db
      .prepare(
        `SELECT o.cobertura_id AS id, x.clase, x.titulo, p.nombre AS proveedor, o.cobertura_alcance AS alcance,
           o.cobertura_motivo AS motivo
         FROM ordenes o LEFT JOIN coberturas x ON x.id = o.cobertura_id LEFT JOIN proveedores p ON p.id = x.proveedor_id
         WHERE o.id = ?`,
      )
      .bind(o.id)
      .first<Omit<Detalle, 'posibles' | 'garantia_ficha'>>(),
    db
      .prepare(
        `SELECT x.id, x.clase, x.titulo, x.proveedor_id, p.nombre AS proveedor, x.estado, x.desde, x.hasta, x.renueva_meses,
           x.preaviso_dias, x.max_intervenciones, x.max_horas_uso, x.mano_obra, x.repuestos, x.desplazamiento, x.excluye,
           a.horas_uso,
           (SELECT group_concat(substr(z.creada, 1, 10)) FROM ordenes z
             WHERE z.cobertura_id = x.id AND z.estado <> 'cancelada' AND z.id <> ?2) AS usos
         FROM cobertura_activos ca JOIN coberturas x ON x.id = ca.cobertura_id JOIN proveedores p ON p.id = x.proveedor_id
         JOIN activos a ON a.id = ca.activo_id
         WHERE ca.activo_id = ?1 AND x.estado = 'vigente' ORDER BY x.clase = 'contrato', x.id`,
      )
      .bind(o.activo_id, o.id)
      .all<
        Vigencia &
          Omit<Detalle['posibles'][number], 'vence'> & {
            max_horas_uso: number | null;
            horas_uso: number;
            usos: string | null;
          }
      >(),
    db
      .prepare('SELECT garantia_hasta FROM activos WHERE id = ? AND garantia_hasta >= ?')
      .bind(o.activo_id, dia)
      .first<{ garantia_hasta: string }>(),
  ]);
  return {
    ...decidido!,
    garantia_ficha: ficha?.garantia_hasta ?? null,
    posibles: posibles.results
      .filter((x) => {
        const { desde } = periodo(x, dia);
        const usadas = (x.usos ?? '').split(',').filter((d) => d && d >= desde).length;
        return cubre(situacion(x, usadas, dia), x.horas_uso, x.max_horas_uso);
      })
      .map((x) => ({
        ...{ id: x.id, clase: x.clase, titulo: x.titulo, proveedor_id: x.proveedor_id, proveedor: x.proveedor },
        ...{ mano_obra: x.mano_obra, repuestos: x.repuestos, desplazamiento: x.desplazamiento, excluye: x.excluye },
        vence: periodo(x, dia).vence,
      })),
  };
}
