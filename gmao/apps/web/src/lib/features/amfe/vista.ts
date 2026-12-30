import type { Respuesta } from '#lib/api/client.ts';

export type Amfe = Respuesta<'/api/amfes'>[number];
export type FichaAmfe = Respuesta<'/api/amfes/{id}'>;
export type Fallo = FichaAmfe['filas'][number];
export type Escala = FichaAmfe['escala'];
export type Eje = 'gravedad' | 'frecuencia' | 'deteccion';

export const EJES: Record<Eje, string> = {
  gravedad: 'Cómo de grave sería',
  frecuencia: 'Cada cuánto pasa',
  deteccion: 'Si se ve venir',
};
export const ESTADOS = {
  borrador: { nombre: 'Sin aprobar', tono: '' },
  aprobado: { nombre: 'Aprobado', tono: 'bien' },
  con_cambios: { nombre: 'Con cambios sin aprobar', tono: 'violeta' },
  retirado: { nombre: 'Retirado', tono: 'gris' },
} as const;
export const SITUACIONES = {
  bien: { nombre: 'Por debajo del límite', tono: 'bien' },
  sin_decidir: { nombre: 'Falta decidir qué se hace', tono: 'alerta' },
  con_accion: { nombre: 'Con una acción en marcha', tono: 'aviso' },
  por_revalorar: { nombre: 'Acción hecha, vuelve a puntuarlo', tono: 'violeta' },
  aceptada: { nombre: 'Se deja así', tono: 'gris' },
} as const;

/** Lo que significa una puntuación, con las palabras de la escala con la que se hizo. */
export const significa = (e: Escala, eje: Eje, valor: number): string =>
  e[eje].find((n) => n.valor === valor)?.texto ?? String(valor);

export const pasa = (p: Record<Eje, number>, e: Escala): boolean =>
  p.gravedad * p.frecuencia * p.deteccion >= e.limite_npr || p.gravedad >= e.limite_gravedad;
