/** Acceso de emergencia: reglas sin base de datos. Ver docs/ingenieria/adr/0022-acceso-de-emergencia.md. */

/** Lo más que dura un acceso de emergencia. */
export const HORAS_MAXIMAS_EMERGENCIA = 4;

export type EstadoEmergencia = 'en_curso' | 'por_revisar' | 'revisado';

/** Los sellos van en UTC con el formato de SQLite, que se compara como texto. */
export function estadoEmergencia(
  a: { hasta: string; terminado: string | null; revisado: string | null },
  ahora: string,
): EstadoEmergencia {
  if (a.revisado !== null) return 'revisado';
  return a.terminado === null && a.hasta > ahora ? 'en_curso' : 'por_revisar';
}
