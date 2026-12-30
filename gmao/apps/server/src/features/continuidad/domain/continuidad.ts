import { fail } from '../../../shared/errors.ts';

/**
 * Plan de continuidad (ADR 0062): reglas sin base de datos para los pasos de una simulación y para compararla con los
 * objetivos del servicio. Punto de recuperación (RPO): lo más que se pueden perder, en horas de datos. Tiempo de
 * recuperación (RTO): lo más que se puede tardar en volver a dar el servicio.
 */
export interface Paso {
  paso: string;
  hora: string;
  resultado: 'bien' | 'mal' | 'omitido';
  nota: string;
}

export interface Medido {
  perdida_horas: number;
  duracion_horas: number;
  datos_utilizables: boolean;
}

export interface Objetivos {
  rpo_horas: number;
  rto_horas: number;
}

const FECHA_HORA = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/;
const instante = (v: string) => Date.parse(`${v.replace(' ', 'T')}Z`);

/** Una fecha y hora «AAAA-MM-DD HH:MM» válida, sin zona (UTC), con segundos. */
export function fechaHora(v: unknown, campo: string): string {
  if (typeof v !== 'string' || !FECHA_HORA.test(v.trim()) || !Number.isFinite(instante(v.trim())))
    fail(400, `${campo}: pon fecha y hora (AAAA-MM-DD HH:MM)`);
  const t = v.trim();
  return t.length === 16 ? `${t}:00` : t;
}

/** Horas entre dos instantes, con dos decimales. */
export const horasEntre = (desde: string, hasta: string): number =>
  Math.round((instante(hasta) - instante(desde)) / 36_000) / 100;

/** La secuencia de la recuperación: de 1 a 50 pasos, en orden, dentro de la simulación. */
export function comprobarPasos(v: unknown, inicio: string, fin: string): Paso[] {
  if (!Array.isArray(v) || !v.length || v.length > 50) fail(400, 'Pon los pasos de la recuperación (de 1 a 50)');
  let anterior = inicio;
  return v.map((x: unknown, i) => {
    const p = (x ?? {}) as Record<string, unknown>;
    const paso = typeof p.paso === 'string' ? p.paso.trim().slice(0, 200) : '';
    if (!paso) fail(400, `Paso ${i + 1}: falta qué se hizo`);
    const hora = fechaHora(p.hora, `Paso ${i + 1}`);
    if (hora < anterior || hora > fin)
      fail(400, `Paso ${i + 1}: la hora tiene que ir en orden, entre el inicio y el fin`);
    anterior = hora;
    const resultado = p.resultado;
    if (resultado !== 'bien' && resultado !== 'mal' && resultado !== 'omitido')
      fail(400, `Paso ${i + 1}: el resultado es bien, mal u omitido`);
    return { paso, hora, resultado, nota: typeof p.nota === 'string' ? p.nota.trim().slice(0, 300) : '' };
  });
}

/** Lo real frente a lo que se quería. Cumple si no se pierde ni se tarda más y los datos se pueden usar. */
export function evaluar(m: Medido, o: Objetivos): { resultado: 'cumple' | 'no_cumple'; incumple: string[] } {
  const incumple: string[] = [];
  if (m.perdida_horas > o.rpo_horas)
    incumple.push(`Se perderían ${m.perdida_horas} h de datos y el objetivo es ${o.rpo_horas} h`);
  if (m.duracion_horas > o.rto_horas)
    incumple.push(`Se tardó ${m.duracion_horas} h en recuperar y el objetivo es ${o.rto_horas} h`);
  if (!m.datos_utilizables) incumple.push('Los datos recuperados no se pueden usar');
  return { resultado: incumple.length ? 'no_cumple' : 'cumple', incumple };
}
