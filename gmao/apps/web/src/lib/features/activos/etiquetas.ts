/** Nombres para la pantalla de la criticidad y el estado de las máquinas. */

export const CRITICIDADES = {
  A: 'A: si para, para la producción o es un riesgo',
  B: 'B: importante, con alternativa',
  C: 'C: poco importante',
} as const;

export const ESTADOS_ACTIVO = { servicio: 'En servicio', parada: 'Parada', baja: 'De baja' } as const;
