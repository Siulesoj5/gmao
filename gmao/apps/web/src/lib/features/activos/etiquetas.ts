/** Nombres para la pantalla de la criticidad y el estado de las máquinas. */

export const CRITICIDADES = {
  A: 'A: si para, para la producción o es un riesgo',
  B: 'B: importante, con alternativa',
  C: 'C: poco importante',
} as const;

/** Los niveles que salen de evaluarla con criterios, con el tono de su chapa. */
export const NIVELES_CRITICIDAD = {
  baja: { nombre: 'Baja', tono: 'gris' },
  media: { nombre: 'Media', tono: 'aviso' },
  alta: { nombre: 'Alta', tono: 'alerta' },
  critica: { nombre: 'Crítica', tono: 'alerta' },
} as const;

export const EVENTOS = {
  alta: 'Alta',
  traslado: 'Traslado',
  codigo: 'Cambio de código',
  conjunto: 'Cambio de conjunto',
  criticidad: 'Cambio de criticidad',
  estado: 'Cambio de estado',
  contador: 'Cambio de cuentahoras',
  baja: 'Baja',
  reactivacion: 'Vuelve al uso',
} as const;

export const TITULARIDADES = {
  '': 'Sin decir',
  propia: 'De la empresa',
  alquilada: 'Alquilada',
  leasing: 'En leasing',
  cedida: 'Cedida',
} as const;
export const ESTADOS_ACTIVO = { servicio: 'En servicio', parada: 'Parada', baja: 'De baja' } as const;
