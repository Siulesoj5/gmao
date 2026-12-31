import type { OpResponse } from '../../../shared/contract.ts';
import { loQueFalta, repaso, tocaRevisar } from '../domain/maletin.ts';

type Ficha = OpResponse<'getMaletinesById'>;
export type Fila = Pick<Ficha, 'id' | 'nombre' | 'donde' | 'persona_id' | 'persona' | 'cada_meses' | 'revisado'> & {
  organizacion_id: number;
  creado: string;
};
type DeMaletin<T> = T & { maletin_id: number };
export type Linea = DeMaletin<Omit<Ficha['lineas'][number], 'hay' | 'falta'>>;
export type Contenido = DeMaletin<Ficha['contenido'][number]>;

const NOMBRE = "COALESCE(r.descripcion, i.codigo || ' ' || i.nombre) AS nombre, COALESCE(r.unidad, 'ud') AS unidad";
const COSA = 'LEFT JOIN repuestos r ON r.id = x.repuesto_id LEFT JOIN instrumentos i ON i.id = x.instrumento_id';

function porMaletin<T extends { maletin_id: number }>(xs: T[]): Map<number, T[]> {
  const m = new Map<number, T[]>();
  for (const x of xs) m.set(x.maletin_id, [...(m.get(x.maletin_id) ?? []), x]);
  return m;
}

/** Los maletines en uso que cumplen una condición sobre `m` (SQL fijo), con lo que llevan. */
export async function leerMaletines(db: D1Database, cond: string, ...datos: (string | number)[]) {
  const de = (tabla: string) => `${tabla} x JOIN maletines m ON m.id = x.maletin_id ${COSA}`;
  const donde = `WHERE m.retirado IS NULL AND ${cond}`;
  const [ms, ls, cs] = await db.batch<Record<string, unknown>>([
    db
      .prepare(
        `SELECT m.id, m.organizacion_id, m.nombre, m.donde, m.persona_id, u.nombre AS persona, m.cada_meses, m.creado,
           (SELECT MAX(v.creado) FROM maletin_revisiones v WHERE v.maletin_id = m.id) AS revisado
         FROM maletines m LEFT JOIN usuarios u ON u.id = m.persona_id ${donde} ORDER BY m.nombre LIMIT 2000`,
      )
      .bind(...datos),
    db
      .prepare(
        `SELECT x.maletin_id, x.id, x.repuesto_id, x.instrumento_id, ${NOMBRE}, x.cantidad
         FROM ${de('maletin_lineas')} ${donde} ORDER BY x.id LIMIT 20000`,
      )
      .bind(...datos),
    db
      .prepare(
        `SELECT x.maletin_id, x.id, x.repuesto_id, x.instrumento_id, ${NOMBRE}, x.cantidad, l.codigo AS lote, l.caduca
         FROM ${de('maletin_contenido')} LEFT JOIN lotes l ON l.id = x.lote_id ${donde}
         ORDER BY nombre, l.caduca IS NULL, l.caduca, x.id LIMIT 20000`,
      )
      .bind(...datos),
  ]);
  const hoy = new Date().toISOString().slice(0, 10);
  const lineas = porMaletin(ls!.results as unknown as Linea[]);
  const contenido = porMaletin(cs!.results as unknown as Contenido[]);
  return (ms!.results as unknown as Fila[]).map((m) => {
    const dentro = contenido.get(m.id) ?? [];
    const r = repaso(lineas.get(m.id) ?? [], dentro, hoy);
    return {
      ...m,
      toca: tocaRevisar(m.revisado, m.creado, m.cada_meses),
      falta: loQueFalta(r),
      ...{ lineas: r, contenido: dentro },
    };
  });
}
export type Maletin = Awaited<ReturnType<typeof leerMaletines>>[number];
