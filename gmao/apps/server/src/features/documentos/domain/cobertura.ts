import { enTramo, type Tramo } from './aplica.ts';
import type { TipoDocumento } from './documento.ts';

/** Un tipo de documento que no puede faltar, y en qué máquinas. */
export interface Exigencia {
  tipo: TipoDocumento;
  /** null: en todas. */
  clase_id: number | null;
  solo_criticas: boolean;
  solo_con_plan: boolean;
}
export interface Serie {
  modelo_id: number | null;
  numero_serie: string;
}
export interface Maquina extends Serie {
  id: number;
  clase_id: number | null;
  criticidad: string;
  /** ¿Tiene algún plan de mantenimiento en marcha? */
  con_plan: boolean;
}
/** Para qué vale un documento que se puede usar hoy. Cada fila lleva una máquina o una clase, y todo lo demás de él. */
export interface Alcance {
  id: number;
  tipo: TipoDocumento;
  general: boolean;
  activo_id: number | null;
  clase_id: number | null;
  modelos: readonly (Tramo & { modelo_id: number })[];
  excluidas: ReadonlySet<number>;
}

const vale = (x: Alcance, m: Maquina): boolean =>
  !x.excluidas.has(m.id) &&
  (x.general ||
    x.activo_id === m.id ||
    (x.clase_id !== null && x.clase_id === m.clase_id) ||
    x.modelos.some((t) => t.modelo_id === m.modelo_id && enTramo(t, m.numero_serie) === true));

/** Las máquinas a las que obliga y, de ellas, las que no tienen ningún documento de ese tipo que valga. */
export function cobertura<M extends Maquina>(
  e: Exigencia,
  maquinas: readonly M[],
  alcances: readonly Alcance[],
): { obligadas: number; faltan: M[] } {
  const suyas = maquinas.filter(
    (m) =>
      (e.clase_id === null || m.clase_id === e.clase_id) &&
      (!e.solo_criticas || m.criticidad === 'A') &&
      (!e.solo_con_plan || m.con_plan),
  );
  const hay = alcances.filter((x) => x.tipo === e.tipo);
  return { obligadas: suyas.length, faltan: suyas.filter((m) => !hay.some((x) => vale(x, m))) };
}
