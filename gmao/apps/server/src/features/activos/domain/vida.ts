import { fail } from '../../../shared/errors.ts';
import { isoDate, optionalText } from '../../../shared/http.ts';
import type { ESTADOS_ACTIVO } from './reglas.ts';

/** Lo que le pasa a una máquina a lo largo de su vida, sin base de datos (ADR 0026). */

export const TIPOS_EVENTO = [
  'alta',
  'traslado',
  'codigo',
  'conjunto',
  'criticidad',
  'estado',
  'contador',
  'baja',
  'reactivacion',
] as const;
export type TipoEvento = (typeof TIPOS_EVENTO)[number];

export interface Evento {
  tipo: TipoEvento;
  antes: string;
  despues: string;
}

/** Lo de la ficha que deja rastro, con los nombres que se leen y no con los números. */
export interface Situacion {
  codigo: string;
  ubicacion: string;
  conjunto: string;
  criticidad: string;
  estado: (typeof ESTADOS_ACTIVO)[number];
}

const TIPO_DE = {
  ubicacion: 'traslado',
  codigo: 'codigo',
  conjunto: 'conjunto',
  criticidad: 'criticidad',
  estado: 'estado',
} as const;

/** Qué ha pasado entre dos fichas de la misma máquina. La baja y la reactivación van por su camino. */
export function cambiosDeFicha(antes: Situacion, despues: Situacion): Evento[] {
  if (antes.estado !== despues.estado) {
    if (despues.estado === 'baja') fail(400, 'Para darla de baja usa «Dar de baja», en su ficha');
    if (antes.estado === 'baja') fail(400, 'Está de baja: usa «Volver a ponerla en uso», en su ficha');
  }
  return (Object.keys(TIPO_DE) as (keyof typeof TIPO_DE)[])
    .filter((k) => antes[k] !== despues[k])
    .map((k) => ({ tipo: TIPO_DE[k], antes: antes[k], despues: despues[k] }));
}

/** Trasladarla o cambiarle el código pide decir por qué. */
export function motivoDeCambio(eventos: readonly Evento[], v: unknown): string {
  const motivo = optionalText(v, 300);
  if (!motivo && eventos.some((e) => e.tipo === 'traslado' || e.tipo === 'codigo'))
    fail(400, 'Di por qué cambia de sitio o de código');
  return motivo;
}

/** Cuándo pasó: hoy si no se dice, y nunca más tarde. */
export function fechaEfectiva(v: unknown, hoy: string): string {
  if (v === undefined || v === null || v === '') return hoy;
  const f = isoDate(v) ?? fail(400, 'Fecha no válida');
  return f > hoy ? fail(400, 'La fecha no puede ser posterior a hoy') : f;
}
