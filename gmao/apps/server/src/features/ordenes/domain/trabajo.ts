import { fail } from '../../../shared/errors.ts';

/**
 * Reglas del trabajo en la orden que no dependen de la base de datos.
 *
 * Permisos de trabajo: trabajos que, además de la consignación de la máquina, piden que alguien con autoridad los
 * autorice antes de empezar. Son los que la evaluación de riesgos suele marcar como especiales (Ley 31/1995 de
 * Prevención de Riesgos Laborales, art. 16; RD 614/2001 para el riesgo eléctrico; RD 1215/1997, modificado por el
 * RD 2177/2004, para los trabajos temporales en altura).
 */
export const PERMISOS_TRABAJO = ['caliente', 'altura', 'confinado', 'electrico'] as const;
export type PermisoTrabajo = (typeof PERMISOS_TRABAJO)[number];

/** Por qué se para un trabajo. */
export const MOTIVOS_ESPERA = [
  'material',
  'produccion',
  'personal',
  'proveedor',
  'autorizacion',
  'seguridad',
  'otro',
] as const;

/** Cómo dice quien avisa que está la máquina. No es su estado en el programa ni el del aviso. */
export const ESTADOS_OBSERVADOS = ['', 'parada', 'fallos', 'a_ratos', 'bien', 'no_se'] as const;

/** Resultado de una inspección obligatoria, como lo da el organismo de control. */
export const RESULTADOS_INSPECCION = ['favorable', 'condicionada', 'desfavorable'] as const;

export const RESULTADOS_TAREA = ['ok', 'mal', 'na'] as const;
export type ResultadoTarea = (typeof RESULTADOS_TAREA)[number] | '';

interface TareaLimites {
  tipo: 'check' | 'medida';
  minimo: number | null;
  maximo: number | null;
}

/**
 * El resultado de una tarea del checklist. En una de medida con valor, lo decide el valor: fuera de [mínimo, máximo]
 * es «mal», dentro es «ok» (un límite que falta no cuenta). Sin valor, vale lo que se marque. '' la deja sin hacer.
 */
export function resultadoTarea(t: TareaLimites, marcado: unknown, valor: number | null): ResultadoTarea {
  if (t.tipo === 'medida' && valor !== null) {
    const fuera = (t.minimo !== null && valor < t.minimo) || (t.maximo !== null && valor > t.maximo);
    return fuera ? 'mal' : 'ok';
  }
  if (marcado === '' || marcado === undefined || marcado === null) return '';
  if (typeof marcado !== 'string' || !(RESULTADOS_TAREA as readonly string[]).includes(marcado))
    fail(400, 'Resultado no válido');
  if (t.tipo === 'medida' && marcado === 'ok') fail(400, 'En una tarea de medida, escribe el valor');
  return marcado as ResultadoTarea;
}
