import type { Respuesta } from '#lib/api/client.ts';

export type Proyecto = Respuesta<'/api/proyectos'>[number];
export type FichaProyecto = Respuesta<'/api/proyectos/{id}'>;
export type Paso = FichaProyecto['pasos'][number]['que'];

/** Qué se hace en cada fase, dicho para quien no conoce el método. */
export const FASES: Record<Proyecto['fase'], { nombre: string; ayuda: string }> = {
  planificar: { nombre: 'Planificar', ayuda: 'Di cuánto da ahora, a cuánto quieres llegar y qué se va a hacer.' },
  hacer: { nombre: 'Hacer', ayuda: 'Se hacen las acciones encargadas.' },
  comprobar: { nombre: 'Comprobar', ayuda: 'Mide otra vez y mira si ha mejorado.' },
  actuar: { nombre: 'Actuar', ayuda: 'Si ha funcionado, déjalo como norma y cierra. Si no, da otra vuelta.' },
  definir: { nombre: 'Definir', ayuda: 'Di cuál es el problema, quién lo lleva y a cuánto quieres llegar.' },
  medir: { nombre: 'Medir', ayuda: 'Apunta cuánto da ahora y de dónde sale el dato.' },
  analizar: { nombre: 'Analizar', ayuda: 'Busca la causa con un análisis y enlázalo aquí.' },
  mejorar: { nombre: 'Mejorar', ayuda: 'Encarga y haz las acciones que quitan la causa.' },
  controlar: { nombre: 'Controlar', ayuda: 'Mide otra vez y asegura que se mantiene.' },
};
export const METODOS = {
  pdca: {
    nombre: 'Planificar, hacer, comprobar y actuar (PDCA)',
    fases: ['planificar', 'hacer', 'comprobar', 'actuar'],
  },
  dmaic: {
    nombre: 'Definir, medir, analizar, mejorar y controlar (DMAIC)',
    fases: ['definir', 'medir', 'analizar', 'mejorar', 'controlar'],
  },
} as const satisfies Record<Proyecto['metodo'], { nombre: string; fases: readonly Proyecto['fase'][] }>;
export const ESTADOS_PROYECTO = {
  abierto: { nombre: 'En marcha', tono: '' },
  cerrado: { nombre: 'Terminado', tono: 'bien' },
  cancelado: { nombre: 'Cancelado', tono: 'gris' },
} as const;
export const NIVELES = ['Muy poco', 'Poco', 'Normal', 'Bastante', 'Mucho'] as const;
export const QUE_PASO: Record<Paso, string> = {
  pasar: 'Terminada la fase de',
  volver: 'Vuelta atrás desde',
  otra_vuelta: 'Otra vuelta desde',
  cerrar: 'Terminado en',
  cancelar: 'Cancelado en',
};

/** Primero los que están en marcha, y de esos, por los que merece más la pena empezar. */
export const ordenar = <T extends Pick<Proyecto, 'estado' | 'prioridad' | 'titulo'>>(l: readonly T[]): T[] =>
  [...l].sort(
    (a, b) =>
      Number(b.estado === 'abierto') - Number(a.estado === 'abierto') ||
      b.prioridad - a.prioridad ||
      a.titulo.localeCompare(b.titulo),
  );

/** Cuánto se ha avanzado, en palabras. */
export function avance(logro: number | null): { texto: string; tono: string } {
  if (logro === null) return { texto: 'Sin medir todavía', tono: 'gris' };
  if (logro >= 100) return { texto: 'Objetivo conseguido', tono: 'bien' };
  if (logro < 0) return { texto: 'Peor que al empezar', tono: 'alerta' };
  if (logro === 0) return { texto: 'Igual que al empezar', tono: 'aviso' };
  return { texto: `${logro} % del camino`, tono: '' };
}
