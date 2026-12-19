/** Nombres para la pantalla del mantenimiento preventivo basado en la condición. */

export type Nivel = 'sin_datos' | 'normal' | 'alerta' | 'alarma';

export const NIVELES: Record<Nivel, { nombre: string; tono: string }> = {
  sin_datos: { nombre: 'Sin medidas', tono: '' },
  normal: { nombre: 'Normal', tono: 'bien' },
  alerta: { nombre: 'Alerta', tono: 'aviso' },
  alarma: { nombre: 'Alarma', tono: 'alerta' },
};

/** Modalidades de la UNE-EN 13306:2018 tal como se enseñan. */
export const MODALIDADES: Record<string, string> = {
  inmediato: 'Correctivo inmediato',
  diferido: 'Correctivo diferido',
  sistematico: 'Preventivo sistemático',
  condicional: 'Preventivo condicional',
  predictivo: 'Preventivo predictivo',
  '': '',
};
