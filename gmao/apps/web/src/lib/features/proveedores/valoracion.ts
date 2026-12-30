import type { Respuesta } from '#lib/api/client.ts';

export type Valorado = Respuesta<'/api/valoraciones'>['proveedores'][number];
export type ModeloValoracion = Respuesta<'/api/valoraciones'>['modelos'][number];
export type Criterio = ModeloValoracion['criterios'][number]['criterio'];

export const PARA = { material: 'Material', servicio: 'Trabajos' } as const;
export const CRITERIOS: Record<Criterio, { nombre: string; casos: string }> = {
  entregas: { nombre: 'Pedidos que llegan a tiempo', casos: 'pedidos con fecha' },
  material: { nombre: 'Material que se acepta al revisarlo', casos: 'entradas revisadas' },
  incidencias: { nombre: 'Pedidos sin incidencias', casos: 'pedidos' },
  plazos: { nombre: 'Llega y resuelve en el plazo del contrato', casos: 'plazos' },
  repite: { nombre: 'La avería no vuelve en 30 días', casos: 'trabajos' },
  no_conformidades: { nombre: 'Sin no conformidades', casos: 'pedidos o trabajos' },
};
export const CRITERIOS_DE: Record<keyof typeof PARA, Criterio[]> = {
  material: ['entregas', 'material', 'incidencias', 'no_conformidades'],
  servicio: ['plazos', 'repite', 'no_conformidades'],
};
export const RECOMENDACIONES = {
  mantener: { nombre: 'Seguir con él', tono: 'bien' },
  condicionar: { nombre: 'Seguir con condiciones', tono: 'aviso' },
  suspender: { nombre: 'Dejar de contar con él', tono: 'alerta' },
  revisar: { nombre: 'Mirarlo aparte', tono: 'gris' },
} as const;

/** Cuánto ha cambiado desde la última valoración aprobada. Menos de un punto no es un cambio. */
export function cambio(v: Pick<Valorado, 'nota' | 'hechas'>): number | null {
  const antes = v.hechas.filter((h) => h.estado === 'aprobada').at(-1);
  if (!antes || v.nota === null) return null;
  const d = Math.round(v.nota - antes.nota);
  return d === 0 ? 0 : d;
}
