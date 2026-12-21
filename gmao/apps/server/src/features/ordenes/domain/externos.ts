import { fail } from '../../../shared/errors.ts';

/**
 * Órdenes internas, externas y mixtas. Reglas sin base de datos.
 *
 * - Interna: la hace solo el personal propio.
 * - Externa: la hace un proveedor homologado.
 * - Mixta: personal propio y proveedor a la vez.
 *
 * Lo técnico (quién la hace, cuándo, con qué) lo decide quien planifica (`ordenes.planificar`). Lo económico (aprobar
 * el gasto que ha presupuestado el proveedor) es otro permiso, `compras.aprobar`, que puede tener otra persona.
 */
export const EJECUCIONES = ['interna', 'externa', 'mixta'] as const;
export type Ejecucion = (typeof EJECUCIONES)[number];

export interface DatosExternos {
  ejecucion: Ejecucion;
  presupuesto_externo: number | null;
  gasto_aprobado: string | null;
}

/**
 * ¿Hace falta aprobar el gasto antes de empezar? Solo si la orden es externa o mixta, tiene presupuesto, el
 * presupuesto pasa del umbral de la organización y nadie lo ha aprobado aún.
 */
export const faltaAprobarGasto = (o: DatosExternos, umbral: number): boolean =>
  o.ejecucion !== 'interna' && o.presupuesto_externo !== null && o.presupuesto_externo > umbral && !o.gasto_aprobado;

/** Lo que pide cada tipo de ejecución: una externa o mixta lleva proveedor y motivo; una interna, ninguno de los dos. */
export function comprobarEjecucion(e: Ejecucion, proveedor: number | null, motivo: string | null): void {
  if (e === 'interna') return;
  if (proveedor === null) fail(400, 'Una orden externa o mixta necesita el proveedor');
  if (!motivo) fail(400, 'Di por qué se encarga fuera (motivo de externalización)');
}

/**
 * Cuántas aprobaciones de personas distintas pide un gasto: una, o dos si el presupuesto llega al umbral de doble
 * aprobación de la organización (0: nunca hacen falta dos).
 */
export const aprobacionesNecesarias = (presupuesto: number, umbralDoble: number): 1 | 2 =>
  umbralDoble > 0 && presupuesto >= umbralDoble ? 2 : 1;

/**
 * Separación de funciones: quien puso el presupuesto no aprueba su propio gasto, y una misma persona no cuenta dos
 * veces como aprobación independiente.
 */
export function comprobarAprobador(quien: number, presupuestoPor: number | null, yaAprobaron: readonly number[]): void {
  if (presupuestoPor !== null && quien === presupuestoPor)
    fail(403, 'Quien pone el presupuesto no puede aprobar su propio gasto: lo aprueba otra persona');
  if (yaAprobaron.includes(quien)) fail(409, 'Ya has aprobado este gasto: la otra aprobación la da otra persona');
}
