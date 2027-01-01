import type { Indicador } from './catalogo.ts';

/** En qué punto está un indicador, para buscar por ello. */
export const SITUACIONES = {
  mal: 'Lejos de su objetivo',
  aviso: 'Cerca del límite',
  bien: 'En su objetivo',
  sin_objetivo: 'Sin objetivo',
  sin_datos: 'Faltan datos',
} as const;
export type Situacion = keyof typeof SITUACIONES;

export interface Filtro {
  busca: string;
  familia: string;
  nivel: string;
  situacion: '' | Situacion;
  /** Quién lo lleva. Solo lo dicen los propios. */
  responsable: string;
}
export const VACIO: Filtro = { busca: '', familia: '', nivel: '', situacion: '', responsable: '' };

type Visto = Pick<
  Indicador,
  'nombre' | 'formula' | 'familia' | 'nivel' | 'responsable' | 'cumple' | 'objetivo' | 'estado'
>;

/** Lo que se escribe, sin tildes ni mayúsculas. */
const llano = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

function esta(x: Visto, s: Situacion): boolean {
  if (s === 'sin_datos') return x.estado !== 'valido';
  if (s === 'sin_objetivo') return !x.objetivo;
  return x.cumple === s;
}

/** Busca en el nombre, en cómo se calcula y en quién lo lleva. */
export const filtrar = <T extends Visto>(lista: readonly T[], f: Filtro): T[] =>
  lista.filter(
    (x) =>
      (!f.familia || x.familia === f.familia) &&
      (!f.nivel || x.nivel === f.nivel) &&
      (!f.responsable || x.responsable === f.responsable) &&
      (!f.situacion || esta(x, f.situacion)) &&
      llano(`${x.nombre} ${x.formula} ${x.responsable ?? ''}`).includes(llano(f.busca)),
  );

/** Los favoritos, lo primero; los demás, por tema. Cada uno sale una sola vez. */
export function grupos<T extends { familia: string }>(
  lista: readonly T[],
  favorito: (x: T) => boolean,
): { nombre: string; lista: T[] }[] {
  const resto = lista.filter((x) => !favorito(x));
  return [
    { nombre: 'Tus favoritos', lista: lista.filter(favorito) },
    ...[...new Set(resto.map((x) => x.familia))].map((f) => ({
      nombre: f,
      lista: resto.filter((x) => x.familia === f),
    })),
  ].filter((g) => g.lista.length);
}
