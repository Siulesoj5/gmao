/**
 * Buzón de sugerencias: cualquiera con `sugerencias.enviar` propone una mejora (de seguridad, de calidad…), quien
 * tiene `sugerencias.gestionar` la estudia, la contesta y, si sale adelante, la convierte en una orden de mejora.
 */
export const CATEGORIAS_SUGERENCIA = ['seguridad', 'mejora', 'calidad', 'medio_ambiente', 'otra'] as const;
export type CategoriaSugerencia = (typeof CATEGORIAS_SUGERENCIA)[number];

export const ESTADOS_SUGERENCIA = ['nueva', 'en_estudio', 'aceptada', 'rechazada', 'hecha'] as const;
export type EstadoSugerencia = (typeof ESTADOS_SUGERENCIA)[number];

export const NOMBRES_CATEGORIA: Record<CategoriaSugerencia, string> = {
  seguridad: 'Seguridad',
  mejora: 'Mejora',
  calidad: 'Calidad',
  medio_ambiente: 'Medio ambiente',
  otra: 'Otra',
};

/** Una sugerencia rechazada o hecha está cerrada: ya no se convierte en orden. */
export const cerrada = (estado: EstadoSugerencia): boolean => estado === 'rechazada' || estado === 'hecha';

/** Prioridad de la orden de mejora que sale de una sugerencia: las de seguridad, alta (2); el resto, normal (3). */
export const prioridadDeSugerencia = (categoria: CategoriaSugerencia): number => (categoria === 'seguridad' ? 2 : 3);
