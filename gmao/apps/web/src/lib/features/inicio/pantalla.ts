import type { Respuesta } from '#lib/api/client.ts';

/** Lo que enseña una pantalla del taller. */
export type VistaPantalla = Respuesta<'/api/pantalla'>;
export type BloquePantalla = VistaPantalla['bloques'][number];

export const BLOQUES_PANTALLA: Record<BloquePantalla, { nombre: string; que: string }> = {
  cifras: { nombre: 'Cómo va el taller', que: 'Máquinas paradas, trabajos abiertos, atrasados y hechos esta semana' },
  paradas: { nombre: 'Máquinas paradas', que: 'Cuáles son, dónde están y desde cuándo' },
  averias: { nombre: 'Averías abiertas', que: 'Primero las más urgentes' },
  hoy: { nombre: 'Trabajos para hoy', que: 'Los de hoy y los que se han quedado atrás' },
};

/** Cuánto hace, en corto. Los dos sellos son del servidor, en UTC. */
export function haceCuanto(desde: string | null, ahora: string): string {
  if (!desde) return '';
  const ms = (s: string) => Date.parse(`${s.replace(' ', 'T')}${s.length > 10 ? '' : 'T00:00:00'}Z`);
  const min = Math.max(0, Math.floor((ms(ahora) - ms(desde)) / 60_000));
  if (min < 60) return `${min} min`;
  if (min < 48 * 60) return `${Math.floor(min / 60)} h`;
  return `${Math.floor(min / 1440)} días`;
}

/** El código del enlace va detrás de «#», que no llega al servidor ni a los registros. */
export const codigoDelEnlace = (hash: string): string => /^#([0-9a-f]{64})$/.exec(hash)?.[1] ?? '';
export const enlaceDe = (origen: string, codigo: string): string => `${origen}/pantalla#${codigo}`;
