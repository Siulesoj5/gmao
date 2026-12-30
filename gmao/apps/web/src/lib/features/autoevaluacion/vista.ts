import type { Respuesta } from '#lib/api/client.ts';

export type FichaAutoevaluacion = Respuesta<'/api/autoevaluaciones/{id}'>;
export type CriterioPuntuado = FichaAutoevaluacion['criterios'][number];
export type Modelo = Respuesta<'/api/autoevaluaciones/modelos'>['modelos'][number];
export type Reconocimiento = Respuesta<'/api/autoevaluaciones/reconocimientos'>[number];

export const ESTADOS = {
  abierta: { nombre: 'Cada uno está puntuando', tono: '' },
  consenso: { nombre: 'Acordando las notas', tono: 'violeta' },
  cerrada: { nombre: 'Terminada', tono: 'bien' },
} as const;
export const TIPOS = { evaluacion: 'Evaluación de fuera', reconocimiento: 'Sello o premio' } as const;

/** Los puntos que se pueden poner, con lo que quieren decir. */
export const PUNTOS = Array.from({ length: 21 }, (_, i) => i * 5).map((valor) => ({
  valor,
  texto: ({ 0: 'nada', 25: 'algo', 50: 'a medias', 75: 'casi todo', 100: 'del todo' } as Record<number, string>)[valor],
}));

/** Cuánto ha cambiado respecto a la anterior, en palabras. */
export function cambio(ahora: number, antes: number): string {
  const d = Math.round((ahora - antes) * 10) / 10;
  return d === 0
    ? 'igual que la anterior'
    : `${Math.abs(d).toLocaleString('es')} ${d > 0 ? 'más' : 'menos'} que la anterior`;
}

/** Hay que hablarlo cuando las notas de unos y otros se separan mucho. */
export const lejos = (notas: readonly { nota: number }[]): boolean =>
  notas.length > 1 && Math.max(...notas.map((n) => n.nota)) - Math.min(...notas.map((n) => n.nota)) >= 30;
