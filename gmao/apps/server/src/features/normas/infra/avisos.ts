import type { Notificacion } from '../../notificaciones/infra/notificar.ts';
import { tocaMirar } from '../domain/norma.ts';

/** Las normas que toca volver a mirar y las versiones aprobadas que empiezan a aplicarse. */
export async function avisosDeNormas(db: D1Database, hoy: string): Promise<Notificacion[]> {
  const [ns, vs] = await db.batch<Record<string, unknown>>([
    db.prepare(
      `SELECT n.id, n.codigo, n.organizacion_id, n.responsable_id, n.cada_meses, n.creado,
         (SELECT MAX(m.fecha) FROM norma_comprobaciones m WHERE m.norma_id = n.id) AS mirada
       FROM normas n WHERE n.retirada IS NULL LIMIT 5000`,
    ),
    db
      .prepare(
        `SELECT v.id AS version, v.edicion, n.id, n.codigo, n.organizacion_id, n.responsable_id
         FROM norma_versiones v JOIN normas n ON n.id = v.norma_id
         WHERE v.aprobada IS NOT NULL AND substr(v.aprobada, 1, 10) < v.desde AND v.desde BETWEEN date(?1, '-7 days') AND ?1
           AND n.retirada IS NULL LIMIT 5000`,
      )
      .bind(hoy),
  ]);
  type Base = { id: number; codigo: string; organizacion_id: number; responsable_id: number | null };
  const base = (n: Base) => ({
    ...{ para: n.responsable_id === null ? ('documentos.editar' as const) : [n.responsable_id] },
    ...{ organizacion: n.organizacion_id, tipo: 'documento' as const, enlace: `/normas/${n.id}` },
  });
  return [
    ...(ns!.results as unknown as (Base & { cada_meses: number; creado: string; mirada: string | null })[]).flatMap(
      (n) => {
        const toca = tocaMirar(n.mirada, n.creado, n.cada_meses);
        return toca > hoy
          ? []
          : [{ ...base(n), texto: `Toca mirar si ha cambiado ${n.codigo}`, clave: `norma:${n.id}:${toca}` }];
      },
    ),
    ...(vs!.results as unknown as (Base & { version: number; edicion: string })[]).map((v) => ({
      ...base(v),
      texto: `Ya se aplica ${v.codigo}, ${v.edicion}`.slice(0, 300),
      clave: `norma-version:${v.version}`,
    })),
  ];
}
