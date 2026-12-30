/** Lo pendiente de calidad, de todas partes, en una sola lista. Sin base de datos. */
export const TIPOS_PENDIENTE = [
  'no_conformidad',
  'accion',
  'proyecto',
  'auditoria',
  'control',
  'aparato',
  'proveedor',
  'amfe',
  'autoevaluacion',
  'riesgo',
  'requisito',
  'certificado',
  'objetivo',
  'revision',
] as const;

export interface Pendiente {
  tipo: (typeof TIPOS_PENDIENTE)[number];
  id: number;
  titulo: string;
  /** Qué falta, en palabras. */
  que: string;
  fecha: string | null;
  responsable_id: number | null;
  responsable: string | null;
  /** Por sí mismo, aunque no se haya pasado de fecha. */
  grave: boolean;
  /** De qué cuelga una acción: se abre desde ahí. */
  de: {
    tipo: 'no_conformidad' | 'proyecto' | 'analisis' | 'amfe' | 'autoevaluacion' | 'riesgo' | 'revision';
    id: number;
  } | null;
}

/** Corre prisa lo grave y lo que se ha pasado de fecha (el mismo día, todavía no). */
export const correPrisa = (x: Pick<Pendiente, 'fecha' | 'grave'>, hoy: string): boolean =>
  x.grave || (x.fecha !== null && x.fecha < hoy);

/** Primero lo que corre prisa y, dentro de eso, por fecha. Lo que no tiene fecha, al final. */
export const ordenar = <T extends Pendiente>(xs: readonly T[], hoy: string): (T & { prisa: boolean })[] =>
  xs
    .map((x) => ({ ...x, prisa: correPrisa(x, hoy) }))
    .sort(
      (a, b) =>
        Number(b.prisa) - Number(a.prisa) ||
        (a.fecha ?? '9999').localeCompare(b.fecha ?? '9999') ||
        a.tipo.localeCompare(b.tipo) ||
        a.id - b.id,
    );
