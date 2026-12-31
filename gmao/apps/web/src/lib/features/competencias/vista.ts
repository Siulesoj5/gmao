import type { Respuesta } from '#lib/api/client.ts';

/** Lo que sabe hacer cada persona, lo que se pide y su formación. */
export type Todo = Respuesta<'/api/competencias'>;
export type Competencia = Todo['competencias'][number];
export type Perfil = Todo['perfiles'][number];
export type Formacion = Todo['formaciones'][number];
export type Resultado = Formacion['personas'][number]['resultado'];
export type Evaluacion = Respuesta<'/api/competencias/personas/{id}'>[number];

export const NIVELES = ['No sabe', 'Con ayuda', 'Sin ayuda', 'Experta', 'Puede enseñar'] as const;
export const nombreNivel = (n: number | null): string => (n === null ? 'Sin evaluar' : NIVELES[n]!);

export const METODOS = {
  observacion: 'Viéndola trabajar',
  prueba: 'Con una prueba',
  experiencia: 'Por su experiencia',
  formacion: 'Por una formación',
} as const;
export const MODALIDADES = { presencial: 'Presencial', en_linea: 'En línea', puesto: 'En el puesto' } as const;
export const RESULTADOS: Record<Resultado, { nombre: string; tono: string }> = {
  apuntada: { nombre: 'Apuntada', tono: '' },
  superada: { nombre: 'Superada', tono: 'bien' },
  no_superada: { nombre: 'No superada', tono: 'aviso' },
  no_fue: { nombre: 'No fue', tono: 'gris' },
};

/** Desde este nivel la persona lo hace sola, y lo crítico lo tienen que hacer solas dos como poco. */
const SOLA = 2;
const MINIMO_CRITICA = 2;

export interface Celda {
  nivel: number | null;
  /** El nivel más alto que piden sus perfiles, o 0. */
  pide: number;
  falta: boolean;
  revisar: string | null;
}

/** Lo que sabe una persona de una competencia, frente a lo que piden sus perfiles. */
export function celda(d: Todo, persona: number, competencia: number): Celda {
  const e = d.niveles.find((n) => n.usuario_id === persona && n.competencia_id === competencia);
  const suyos = d.perfiles.filter((p) => p.personas.includes(persona)).map((p) => p.id);
  const pide = Math.max(
    0,
    ...d.requisitos
      .filter((q) => q.competencia_id === competencia && q.perfil_id !== null && suyos.includes(q.perfil_id))
      .map((q) => q.nivel),
  );
  const nivel = e?.nivel ?? null;
  return { nivel, pide, falta: pide > 0 && (nivel ?? -1) < pide, revisar: e?.revisar ?? null };
}

/** Cuántas personas lo hacen solas, y si para lo crítico son pocas. */
export function cobertura(d: Todo, k: Competencia): { solas: number; pocas: boolean } {
  const solas = d.personas.filter((p) => (celda(d, p.id, k.id).nivel ?? 0) >= SOLA).length;
  return { solas, pocas: k.critica && solas < MINIMO_CRITICA };
}

/** A quién le falta algo de una competencia. */
export const aQuienLeFalta = (d: Todo, competencia: number): number[] =>
  d.personas.filter((p) => celda(d, p.id, competencia).falta).map((p) => p.id);
