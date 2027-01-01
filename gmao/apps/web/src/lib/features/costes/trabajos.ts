import type { Respuesta } from '#lib/api/client.ts';

export type Trabajo = Respuesta<'/api/costes/trabajos/{id}'>;
export type VersionTrabajo = Trabajo['versiones'][number];
export type LineaTrabajo = VersionTrabajo['lineas'][number];

export const ESTADOS_TRABAJO: Record<VersionTrabajo['estado'], { nombre: string; tono: string }> = {
  borrador: { nombre: 'Borrador', tono: 'gris' },
  revision: { nombre: 'Esperando aprobación', tono: 'aviso' },
  aprobado: { nombre: 'Aprobado', tono: 'bien' },
  rechazado: { nombre: 'Rechazado', tono: 'alerta' },
  sustituido: { nombre: 'Anterior', tono: 'gris' },
};
export const CLASES_LINEA: Record<LineaTrabajo['clase'], string> = {
  unidad: 'Unidad de obra',
  mano_obra: 'Mano de obra',
  material: 'Material',
  servicio: 'Servicio de fuera',
  equipo: 'Equipo o alquiler',
  oferta: 'Oferta de un proveedor',
  otro: 'Otra cosa',
};

/** Las líneas por capítulos, en el orden en que salen, con lo que suma cada uno. */
export function capitulos<T extends { capitulo: string; importe: number | null }>(
  lineas: readonly T[],
): { nombre: string; lineas: T[]; total: number }[] {
  const grupos = new Map<string, T[]>();
  for (const l of lineas) grupos.set(l.capitulo, [...(grupos.get(l.capitulo) ?? []), l]);
  return [...grupos].map(([nombre, suyas]) => ({
    nombre,
    lineas: suyas,
    total: Math.round(suyas.reduce((s, l) => s + (l.importe ?? 0), 0) * 100) / 100,
  }));
}

type Comparable = Pick<LineaTrabajo, 'capitulo' | 'concepto' | 'cantidad' | 'precio' | 'importe'>;
export interface Diferencia {
  concepto: string;
  que: 'nueva' | 'quitada' | 'cambiada';
  antes: number | null;
  despues: number | null;
}

/** Qué líneas entran, salen o cambian de una versión a otra. Dos líneas son la misma si se llaman igual. */
export function diferencias(antes: readonly Comparable[], despues: readonly Comparable[]): Diferencia[] {
  const quedan = [...antes];
  const r: Diferencia[] = [];
  for (const d of despues) {
    const i = quedan.findIndex((a) => a.concepto === d.concepto && a.capitulo === d.capitulo);
    if (i < 0) {
      r.push({ concepto: d.concepto, que: 'nueva', antes: null, despues: d.importe });
      continue;
    }
    const a = quedan.splice(i, 1)[0]!;
    if (a.cantidad !== d.cantidad || a.precio !== d.precio)
      r.push({ concepto: d.concepto, que: 'cambiada', antes: a.importe, despues: d.importe });
  }
  return [
    ...r,
    ...quedan.map((a) => ({ concepto: a.concepto, que: 'quitada' as const, antes: a.importe, despues: null })),
  ];
}
