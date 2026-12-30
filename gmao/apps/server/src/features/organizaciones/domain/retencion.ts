import { fail } from '../../../shared/errors.ts';

/**
 * Retención y bloqueos (ADR 0060). Cada organización dice cuánto conserva cada categoría de datos después de cerrarse y
 * por qué; el programa no trae plazos legales, que dependen del país y del contrato. Un bloqueo, mientras dure una
 * investigación, impide eliminar. Reglas sin base de datos.
 */
export const CATEGORIAS_RETENCION = {
  ordenes: 'Órdenes de trabajo y su historial',
  auditoria: 'Auditoría',
  documentos: 'Documentos y archivos',
  personas: 'Datos de las personas',
  medidas: 'Medidas y lecturas',
  almacen: 'Movimientos de almacén',
  costes: 'Costes y gastos',
} as const;
export type CategoriaRetencion = keyof typeof CATEGORIAS_RETENCION;
export const MAX_DIAS_RETENCION = 36_500;

export const esCategoria = (v: unknown): v is CategoriaRetencion =>
  typeof v === 'string' && Object.hasOwn(CATEGORIAS_RETENCION, v);

export function comprobarCategoria(v: unknown): CategoriaRetencion {
  if (!esCategoria(v)) fail(400, `Categoría no válida: ${Object.keys(CATEGORIAS_RETENCION).join(', ')}`);
  return v;
}

export interface Politica {
  categoria: string;
  dias: number;
}

/** El cierre tiene que conservar los datos al menos lo que pide la política más larga. */
export function comprobarConservacion(dias: number, politicas: readonly Politica[]): void {
  const mayor = [...politicas].sort((a, b) => b.dias - a.dias)[0];
  if (mayor && dias < mayor.dias) {
    const nombre = esCategoria(mayor.categoria) ? CATEGORIAS_RETENCION[mayor.categoria] : mayor.categoria;
    fail(400, `La retención de «${nombre}» pide conservar ${mayor.dias} días como mínimo`);
  }
}

export interface Bloqueo {
  id: number;
  organizacion_id: number;
  categoria: string | null;
  motivo: string;
  expediente: string;
}

/**
 * Lo que impide eliminar una organización: los bloqueos sin levantar suyos o de las de arriba (una investigación del
 * grupo alcanza a sus plantas). Devuelve el texto del motivo, que se enseña y queda en la auditoría.
 */
export function motivoBloqueo(bloqueos: readonly Bloqueo[], ambito: readonly number[]): string | null {
  const activos = bloqueos.filter((b) => ambito.includes(b.organizacion_id));
  if (!activos.length) return null;
  return activos.map((b) => `${b.motivo}${b.expediente ? ` (expediente ${b.expediente})` : ''}`).join('; ');
}
