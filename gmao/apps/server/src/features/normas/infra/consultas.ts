import { filtroActivos, orgDe } from '../../../shared/acceso.ts';
import type { OpResponse } from '../../../shared/contract.ts';
import type { SessionUser } from '../../../shared/user.ts';
import { filtroDocumentos } from '../../documentos/infra/acceso.ts';
import { LO_QUE_VALE } from '../../habilitaciones/infra/consultas.ts';

type Ficha = OpResponse<'getNormasById'>;

/** A qué afecta una norma: lo que se ha elegido y lo que sale de ello (máquinas, planes, personas). */
export async function aQueAfecta(db: D1Database, u: SessionUser, id: number): Promise<Ficha['afecta']> {
  const MAQUINAS = `SELECT a.id FROM activos a WHERE ${filtroActivos(u)} AND (
    a.id IN (SELECT activo_id FROM norma_alcances WHERE norma_id = ?1 AND activo_id IS NOT NULL)
    OR a.clase_id IN (SELECT clase_id FROM norma_alcances WHERE norma_id = ?1 AND clase_id IS NOT NULL))`;
  const [maquinas, planes, documentos, habilitaciones, inspecciones] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT id, codigo || ' · ' || nombre AS nombre FROM activos WHERE id IN (${MAQUINAS}) ORDER BY codigo LIMIT 500`,
      )
      .bind(id),
    db
      .prepare(
        `SELECT p.id, a.codigo || ' · ' || p.titulo AS nombre FROM planes p JOIN activos a ON a.id = p.activo_id
         WHERE p.activo = 1 AND ${filtroActivos(u)} AND (p.activo_id IN (${MAQUINAS}) OR p.tipo_inspeccion IN
           (SELECT inspeccion FROM norma_alcances WHERE norma_id = ?1 AND inspeccion IS NOT NULL))
         ORDER BY a.codigo, p.titulo LIMIT 500`,
      )
      .bind(id),
    db
      .prepare(
        `SELECT d.id, d.codigo || ' · ' || d.titulo AS nombre FROM documentos d WHERE ${filtroDocumentos(u)}
           AND d.id IN (SELECT documento_id FROM norma_alcances WHERE norma_id = ? AND documento_id IS NOT NULL)
         ORDER BY d.codigo LIMIT 500`,
      )
      .bind(id),
    db
      .prepare(
        `SELECT t.codigo, t.nombre, (SELECT COUNT(*) FROM ${LO_QUE_VALE} v JOIN relaciones r ON r.usuario_id = v.usuario_id
             AND r.organizacion_id = ${orgDe(u)} AND r.estado = 'activa' WHERE v.tipo = t.codigo) AS personas
         FROM norma_alcances x JOIN tipos_habilitacion t ON t.codigo = x.habilitacion WHERE x.norma_id = ?
         ORDER BY t.nombre`,
      )
      .bind(id),
    db
      .prepare(
        `SELECT t.codigo, t.nombre FROM norma_alcances x JOIN tipos_inspeccion t ON t.codigo = x.inspeccion
         WHERE x.norma_id = ? ORDER BY t.nombre`,
      )
      .bind(id),
  ]);
  return {
    maquinas: maquinas!.results as unknown as Ficha['afecta']['maquinas'],
    planes: planes!.results as unknown as Ficha['afecta']['planes'],
    documentos: documentos!.results as unknown as Ficha['afecta']['documentos'],
    habilitaciones: habilitaciones!.results as unknown as Ficha['afecta']['habilitaciones'],
    inspecciones: inspecciones!.results as unknown as Ficha['afecta']['inspecciones'],
  };
}
