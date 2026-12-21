/** Nombres para la pantalla de las categorías y los estados del buzón de sugerencias. */
export const CATEGORIAS = {
  seguridad: 'Seguridad',
  mejora: 'Mejora',
  calidad: 'Calidad',
  medio_ambiente: 'Medio ambiente',
  otra: 'Otra',
} as const;

export const ESTADOS = {
  nueva: 'Nueva',
  en_estudio: 'En estudio',
  aceptada: 'Aceptada',
  rechazada: 'Rechazada',
  hecha: 'Hecha',
} as const;

export type Categoria = keyof typeof CATEGORIAS;
export type EstadoSugerencia = keyof typeof ESTADOS;
