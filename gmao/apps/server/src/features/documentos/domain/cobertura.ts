import type { TipoDocumento } from './documento.ts';

/** Un tipo de documento que no puede faltar, y en qué máquinas. */
export interface Exigencia {
  tipo: TipoDocumento;
  /** null: en todas. */
  clase_id: number | null;
  solo_criticas: boolean;
}
export interface Maquina {
  id: number;
  clase_id: number | null;
  criticidad: string;
}
/** Para qué vale un documento que se puede usar hoy: para todo, para una máquina o para una clase. */
export interface Alcance {
  tipo: TipoDocumento;
  general: boolean;
  activo_id: number | null;
  clase_id: number | null;
}

/** Las máquinas a las que obliga y, de ellas, las que no tienen ningún documento de ese tipo que valga. */
export function cobertura<M extends Maquina>(
  e: Exigencia,
  maquinas: readonly M[],
  alcances: readonly Alcance[],
): { obligadas: number; faltan: M[] } {
  const suyas = maquinas.filter(
    (m) => (e.clase_id === null || m.clase_id === e.clase_id) && (!e.solo_criticas || m.criticidad === 'A'),
  );
  const hay = alcances.filter((x) => x.tipo === e.tipo);
  if (hay.some((x) => x.general)) return { obligadas: suyas.length, faltan: [] };
  const activos = new Set(hay.map((x) => x.activo_id));
  const clases = new Set(hay.map((x) => x.clase_id).filter((x) => x !== null));
  return {
    obligadas: suyas.length,
    faltan: suyas.filter((m) => !activos.has(m.id) && !(m.clase_id !== null && clases.has(m.clase_id))),
  };
}
