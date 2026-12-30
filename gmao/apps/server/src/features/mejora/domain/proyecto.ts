/**
 * Proyectos de mejora, sin base de datos: las fases de cada método y qué hace falta para pasar a la siguiente.
 * - PDCA (planificar, hacer, comprobar y actuar): Deming, W. E., «Out of the Crisis», 1986; ISO 9001:2015, 0.3.2.
 * - DMAIC (definir, medir, analizar, mejorar y controlar): ISO 13053-1:2011, apartado 7.
 */
export const FASES = {
  pdca: ['planificar', 'hacer', 'comprobar', 'actuar'],
  dmaic: ['definir', 'medir', 'analizar', 'mejorar', 'controlar'],
} as const;
export const TODAS_LAS_FASES = [...FASES.pdca, ...FASES.dmaic] as const;
export type Metodo = keyof typeof FASES;
export type Fase = (typeof FASES)[Metodo][number];
export const METODOS_PROYECTO = Object.keys(FASES) as Metodo[];
export const PASOS = ['pasar', 'volver', 'otra_vuelta', 'cerrar', 'cancelar'] as const;

const orden = (m: Metodo): readonly Fase[] => FASES[m];
export const primera = (m: Metodo): Fase => orden(m)[0]!;
export const esUltima = (m: Metodo, f: Fase): boolean => orden(m).at(-1) === f;
export const siguiente = (m: Metodo, f: Fase): Fase | null => orden(m)[orden(m).indexOf(f) + 1] ?? null;
export const anterior = (m: Metodo, f: Fase): Fase | null => orden(m)[orden(m).indexOf(f) - 1] ?? null;

/** Desde esta fase, el punto de partida y el objetivo ya no se tocan: si no, siempre se podría decir que se cumplió. */
export const fijado = (m: Metodo, f: Fase): boolean => orden(m).indexOf(f) >= (m === 'pdca' ? 1 : 2);

export interface ParaPasar {
  responsable_id: number | null;
  partida: number | null;
  objetivo: number | null;
  /** Hay un análisis de la causa enlazado y cerrado. */
  causa: boolean;
  /** Las acciones de esta vuelta que no se han descartado. */
  acciones: readonly { hecha: string | null }[];
  medidas: readonly { fecha: string }[];
  /** Lo que pide además la organización en esta fase y todavía no está hecho. */
  pedido?: readonly string[];
}

/** Lo que falta para dar por acabada la fase, en palabras. */
export function falta(f: Fase, x: ParaPasar): string[] {
  const sinHacer = x.acciones.filter((a) => !a.hecha).length;
  const terminada = x.acciones.reduce((m, a) => (a.hecha && a.hecha > m ? a.hecha : m), '').slice(0, 10);
  const responsable = x.responsable_id === null && 'decir quién lo lleva';
  const objetivo = x.objetivo === null && 'poner a cuánto se quiere llegar';
  const partida = x.partida === null && 'apuntar cuánto da ahora';
  const alguna = !x.acciones.length && 'encargar alguna acción';
  const hechas = sinHacer > 0 && (sinHacer === 1 ? 'terminar 1 acción' : `terminar ${sinHacer} acciones`);
  const medida = !x.medidas.some((m) => m.fecha >= terminada) && 'medir otra vez, con las acciones ya hechas';
  const pide: Record<Fase, readonly (string | false)[]> = {
    planificar: [responsable, partida, objetivo, alguna],
    hacer: [alguna, hechas],
    comprobar: [medida],
    actuar: [hechas],
    definir: [responsable, objetivo],
    medir: [partida],
    analizar: [!x.causa && 'enlazar un análisis de la causa que esté cerrado'],
    mejorar: [alguna, hechas],
    controlar: [hechas, medida],
  };
  return [...pide[f].filter((t) => t !== false), ...(x.pedido ?? []).map((t) => `entregar «${t}»`)];
}

/** Qué parte del camino se ha hecho, en %: 0 es como al principio y 100 el objetivo. Puede pasarse o ir hacia atrás. */
export function logro(partida: number | null, objetivo: number | null, ultimo: number | null): number | null {
  if (partida === null || objetivo === null || ultimo === null || partida === objetivo) return null;
  // El «+ 0» quita el «−0» que sale al quedarse igual.
  return Math.round(((ultimo - partida) / (objetivo - partida)) * 100) + 0;
}

/**
 * Por cuál empezar: de 1 a 125, más alto antes. Sube con lo que se gana y baja con lo que cuesta y con lo que puede
 * salir mal. Es un criterio del programa, no de una norma.
 */
export const prioridad = (x: { impacto: number; esfuerzo: number; riesgo: number }): number =>
  x.impacto * (6 - x.esfuerzo) * (6 - x.riesgo);
