import { cambiosDe } from '../../preventivo/domain/cambios.ts';

/** Lo que un plan toma de su plantilla. Lo demás (cuándo se hizo, el proveedor, si está en uso) es de cada máquina. */
export const CAMPOS_PLANTILLA = [
  'titulo',
  'instrucciones',
  'especialidad',
  'frecuencia_tipo',
  'frecuencia_valor',
  'gama_id',
  'cada_horas',
  'fija',
  'antelacion_dias',
  'margen_dias',
  'origen',
  'evita',
] as const;
type Campo = (typeof CAMPOS_PLANTILLA)[number];
export type Contenido = Record<Campo, string | number | null>;

export interface Plantilla extends Contenido {
  id: number;
  revision: number;
}
export interface PlanDeMaquina extends Contenido {
  id: number;
  activo_id: number;
  plantilla_id: number | null;
  plantilla_revision: number | null;
  tipo_inspeccion: string | null;
  emision: string | null;
  /** Tiene un cambio por aprobar o aprobado para otro día. */
  cambio_abierto: 0 | 1;
}

/**
 * Cómo está una plantilla en una máquina: `falta`; `igual`; `cambiada`, si la plantilla ha cambiado desde que se puso; o
 * `propia`, si lo distinto se cambió en la máquina.
 */
export type EstadoPlantilla = 'falta' | 'igual' | 'cambiada' | 'propia';

/** El plan de una máquina que corresponde a una plantilla: el que salió de ella o, si no, uno suelto que se llama igual. */
export function planDe(t: Plantilla, planes: readonly PlanDeMaquina[]): PlanDeMaquina | null {
  const titulo = String(t.titulo).toLowerCase();
  return (
    planes.find((p) => p.plantilla_id === t.id) ??
    planes.find((p) => p.plantilla_id === null && String(p.titulo).toLowerCase() === titulo) ??
    null
  );
}

export function comparar(t: Plantilla, p: PlanDeMaquina | null): { estado: EstadoPlantilla; cambios: string } {
  if (!p) return { estado: 'falta', cambios: '' };
  const cambios = cambiosDe({ ...p }, { ...p, ...contenido(t) });
  if (!cambios) return { estado: 'igual', cambios };
  // De un plan que no se sabe de qué número salió no se puede decir quién lo cambió: se enseña como cosa de la máquina.
  const anterior = p.plantilla_revision !== null && p.plantilla_revision < t.revision;
  return { estado: anterior ? 'cambiada' : 'propia', cambios };
}

export const contenido = (x: Contenido): Contenido =>
  Object.fromEntries(CAMPOS_PLANTILLA.map((k) => [k, x[k]])) as Contenido;
