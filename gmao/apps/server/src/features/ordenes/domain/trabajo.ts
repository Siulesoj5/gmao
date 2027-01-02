import { fail } from '../../../shared/errors.ts';
import { optionalDate, optionalText } from '../../../shared/http.ts';
import type { Opcion, TipoPaso } from '../../gamas/domain/pasos.ts';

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
  tipo: TipoPaso;
  minimo: number | null;
  maximo: number | null;
  opciones?: readonly Opcion[];
}

/**
 * El resultado de una tarea del checklist y lo que se ha escrito en ella. En una de medida con valor, lo decide el valor:
 * fuera de [mínimo, máximo] es «mal», dentro es «ok» (un límite que falta no cuenta). En una de elegir, la opción. Lo
 * escrito y las fechas valen siempre. Las tablas van aparte (`leerFilas`) y las firmas también (`firma.ts`). Sin nada de eso, vale lo que se marque. '' la deja sin hacer.
 */
export function resultadoTarea(
  t: TareaLimites,
  marcado: unknown,
  valor: number | null,
  escrito?: unknown,
): { resultado: ResultadoTarea; respuesta: string } {
  const solo = (resultado: ResultadoTarea) => ({ resultado, respuesta: '' });
  if (t.tipo === 'medida' && valor !== null) {
    const fuera = (t.minimo !== null && valor < t.minimo) || (t.maximo !== null && valor > t.maximo);
    return solo(fuera ? 'mal' : 'ok');
  }
  const seEscribe = t.tipo === 'opcion' || t.tipo === 'texto' || t.tipo === 'fecha';
  const respuesta = seEscribe ? optionalText(escrito, 1000) : '';
  if (respuesta) {
    if (t.tipo === 'fecha') return { resultado: 'ok', respuesta: optionalDate(respuesta, 'La fecha')! };
    if (t.tipo === 'texto') return { resultado: 'ok', respuesta };
    const elegida = t.opciones?.find((o) => o.texto === respuesta) ?? fail(400, 'Esa opción no está en la lista');
    return { resultado: elegida.mal ? 'mal' : 'ok', respuesta };
  }
  if (t.tipo === 'firma') fail(400, 'Ese paso se firma');
  if (marcado === '' || marcado === undefined || marcado === null) return solo('');
  if (typeof marcado !== 'string' || !(RESULTADOS_TAREA as readonly string[]).includes(marcado))
    fail(400, 'Resultado no válido');
  if (t.tipo === 'medida' && marcado === 'ok') fail(400, 'En una tarea de medida, escribe el valor');
  if ((seEscribe || t.tipo === 'tabla') && marcado !== 'na') fail(400, 'Falta contestar la tarea');
  if (t.tipo === 'archivo' && marcado === 'mal') fail(400, 'En ese paso se deja un archivo');
  return solo(marcado as ResultadoTarea);
}
