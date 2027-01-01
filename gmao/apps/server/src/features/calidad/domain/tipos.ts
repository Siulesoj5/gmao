import { sumarDias } from '../../preventivo/domain/vencimiento.ts';
import { GRAVEDADES } from './cierre.ts';

/** Qué reglas lleva un tipo de no conformidad. Ver docs/ingenieria/adr/0156-tipos-de-no-conformidad.md. */
export type Gravedad = (typeof GRAVEDADES)[number];
export const CLASES_FECHA = ['casa', 'contrato', 'ley'] as const;

export interface ReglasTipo {
  gravedad_minima: Gravedad | null;
  dias_menor: number | null;
  dias_mayor: number | null;
  dias_critica: number | null;
}

/** ¿Es menos grave de lo que el tipo deja? */
export const pocoGrave = (g: Gravedad | null, minima: Gravedad | null): boolean =>
  g !== null && minima !== null && GRAVEDADES.indexOf(g) < GRAVEDADES.indexOf(minima);

/** El día en que debería estar cerrada, contando desde que se vio. Null si falta la gravedad o el tipo no lo dice. */
export function fechaDelTipo(detectada: string, g: Gravedad | null, t: ReglasTipo | null): string | null {
  const dias = g && t ? t[`dias_${g}`] : null;
  return dias === null ? null : sumarDias(detectada, dias);
}

/**
 * La fecha que queda al guardar. Lo que se escribe a mano manda. Sin fecha, la del tipo. Y si seguía la del tipo y ahora
 * toca otra, porque ha cambiado la gravedad o el tipo, la nueva.
 */
export const fechaQueQueda = (
  escrita: string | null,
  antes: string | null,
  tocaba: string | null,
  toca: string | null,
) => (escrita === null || (escrita === antes && antes === tocaba && toca !== null) ? toca : escrita);
