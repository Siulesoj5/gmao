import { sentenciasNotificar } from '../../notificaciones/infra/notificar.ts';
import { type Periodo, ultimoAcabado } from '../domain/informe.ts';
import { calcular } from './apartados.ts';

export interface Plantilla {
  id: number;
  organizacion_id: number;
  nombre: string;
  periodo: Periodo;
  apartados: string;
  introduccion: string;
  version: number;
}

/** Calcula el informe y lo guarda en borrador. Si ya estaba esa revisión, no hace nada y devuelve null. */
export async function prepararInforme(
  db: D1Database,
  p: Plantilla,
  dias: { desde: string; hasta: string },
  mas: { usuario: number | null; revision?: number; motivo?: string; conclusiones?: string } = { usuario: null },
): Promise<number | null> {
  const apartados = await calcular(db, JSON.parse(p.apartados) as string[], { org: p.organizacion_id, ...dias });
  const fila = await db
    .prepare(
      `INSERT OR IGNORE INTO informes (organizacion_id, plantilla_id, plantilla_version, nombre, desde, hasta, revision,
         motivo, introduccion, apartados, conclusiones, creado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(
      ...[p.organizacion_id, p.id, p.version, p.nombre, dias.desde, dias.hasta, mas.revision ?? 1, mas.motivo ?? ''],
      ...[p.introduccion, JSON.stringify(apartados), mas.conclusiones ?? '', mas.usuario],
    )
    .first<{ id: number }>();
  return fila?.id ?? null;
}

/** Tarea programada: prepara los informes de los periodos que han acabado, pocos cada vez, y avisa a quien los revisa. */
export async function prepararInformes(db: D1Database, hoy: string): Promise<number> {
  const { results } = await db
    .prepare(
      `SELECT p.id, p.organizacion_id, p.nombre, p.periodo, p.apartados, p.introduccion, p.version, p.sola_desde,
         (SELECT MAX(i.desde) FROM informes i WHERE i.plantilla_id = p.id) AS ultimo
       FROM informe_plantillas p JOIN organizaciones g ON g.id = p.organizacion_id
       WHERE p.sola = 1 AND p.activa = 1 AND g.estado = 'activa' ORDER BY p.id`,
    )
    .all<Plantilla & { sola_desde: string | null; ultimo: string | null }>();
  let hechos = 0;
  for (const p of results) {
    const dias = ultimoAcabado(p.periodo, hoy);
    // No se prepara lo que acabó antes de pedir que se hiciera solo.
    if ((p.ultimo ?? '') >= dias.desde || dias.hasta < (p.sola_desde ?? '')) continue;
    const id = await prepararInforme(db, p, dias);
    if (id === null) continue;
    await db.batch(
      sentenciasNotificar(db, {
        ...{ para: 'ordenes.planificar', organizacion: p.organizacion_id, tipo: 'indicador', clave: `informe:${id}` },
        texto: `Ya está preparado el informe «${p.nombre}»: míralo y apruébalo`,
        enlace: `/informes/${id}`,
      }),
    );
    if (++hechos === 2) break;
  }
  return hechos;
}
