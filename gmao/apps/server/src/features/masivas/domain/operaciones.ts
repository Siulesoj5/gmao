import { fail } from '../../../shared/errors.ts';
import type { Permiso } from '../../usuarios/domain/roles.ts';

/**
 * Operaciones en bloque: la misma operación sobre muchas fichas, primero simulada y luego hecha, con el resultado de
 * cada una. Lo que no está en el ámbito de quien la pide no se toca: sale como «fuera de tu ámbito».
 */
export const OPERACIONES = {
  'personas.suspender': {
    nombre: 'Suspender el acceso',
    permiso: 'usuarios.gestionar',
    recurso: 'personas',
    motivo: true,
  },
  'personas.reactivar': {
    nombre: 'Volver a dar acceso',
    permiso: 'usuarios.gestionar',
    recurso: 'personas',
    motivo: false,
  },
  'activos.criticidad': {
    nombre: 'Cambiar la criticidad',
    permiso: 'activos.editar',
    recurso: 'activos',
    motivo: false,
  },
  'activos.trasladar': {
    nombre: 'Trasladar a otra ubicación',
    permiso: 'activos.editar',
    recurso: 'activos',
    motivo: true,
  },
  'ordenes.planificar': {
    nombre: 'Poner día y persona a órdenes',
    permiso: 'ordenes.planificar',
    recurso: 'ordenes',
    motivo: false,
  },
} as const satisfies Record<
  string,
  { nombre: string; permiso: Permiso; recurso: 'personas' | 'activos' | 'ordenes'; motivo: boolean }
>;
export type Operacion = keyof typeof OPERACIONES;
export const NOMBRES_OPERACIONES = Object.keys(OPERACIONES) as Operacion[];
export const esOperacion = (v: unknown): v is Operacion => typeof v === 'string' && v in OPERACIONES;

/** Cuántas fichas, como mucho, en una operación. */
export const MAX_FICHAS = 200;

/**
 * Cuántas órdenes se cambian en cada petición. Cada una mira muchas cosas y la base de datos tiene un tope de consultas
 * por petición: la pantalla las manda de dos en dos. Simular no tiene ese límite.
 */
export const MAX_ORDENES_POR_VEZ = 2;

/** Los ids pedidos: enteros positivos, sin repetir, entre 1 y 200. */
export function leerIds(v: unknown): number[] {
  if (!Array.isArray(v) || !v.length) fail(400, 'Elige al menos una ficha');
  const ids = [...new Set(v.map(Number))];
  if (ids.some((x) => !Number.isInteger(x) || x <= 0)) fail(400, 'Hay un identificador que no vale');
  if (ids.length > MAX_FICHAS) fail(400, `Como mucho, ${MAX_FICHAS} fichas a la vez`);
  return ids;
}

export type Resultado = 'cambia' | 'sin_cambio' | 'error' | 'fuera_de_ambito' | 'hecho';

export interface Fila {
  id: number;
  nombre: string | null;
  resultado: Resultado;
  antes: string | null;
  despues: string | null;
  mensaje: string;
}

/** El resumen de una operación: cuántas cambian (o se han hecho), cuántas se quedan igual, con error o fuera. */
export function resumir(filas: readonly Fila[]) {
  const n = (r: Resultado) => filas.filter((f) => f.resultado === r).length;
  return {
    total: filas.length,
    cambian: n('cambia') + n('hecho'),
    sin_cambio: n('sin_cambio'),
    errores: n('error'),
    fuera: n('fuera_de_ambito'),
  };
}
