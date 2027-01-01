/**
 * Restricciones por campo (ADR 0031). Unos pocos campos se pueden restringir: hace falta un permiso para verlos
 * (`ver`) o para cambiarlos (`cambiar`), además del que da la pantalla. Quien no puede ver un campo lo recibe vacío
 * (lo que vale un campo sin rellenar), y no sale en los datos ni en la búsqueda; quien no puede cambiarlo, puede
 * cambiar lo demás de la ficha, pero ese campo se queda como estaba.
 */
import { fail } from '../../../shared/errors.ts';
import type { Permiso } from '../../usuarios/domain/roles.ts';

/** Los campos que se pueden restringir y lo que vale cada uno vacío. */
export const CAMPOS_RESTRINGIBLES = {
  activos: {
    numero_serie: { nombre: 'Número de serie de la máquina', vacio: '' },
    valor_reposicion: { nombre: 'Valor de reposición de la máquina', vacio: null },
    coste_compra: { nombre: 'Lo que costó la máquina', vacio: null },
  },
  personas: {
    coste_hora: { nombre: 'Coste por hora de una persona', vacio: null },
  },
} as const;
export type Recurso = keyof typeof CAMPOS_RESTRINGIBLES;
export type CampoDe<R extends Recurso> = keyof (typeof CAMPOS_RESTRINGIBLES)[R] & string;
/** «recurso.campo», como se marcan las columnas de los datos. */
export type CampoRestringible = { [R in Recurso]: `${R}.${CampoDe<R>}` }[Recurso];

export const RECURSOS = Object.keys(CAMPOS_RESTRINGIBLES) as Recurso[];
export const esCampo = (recurso: string, campo: string): boolean =>
  Object.hasOwn(CAMPOS_RESTRINGIBLES, recurso) && Object.hasOwn(CAMPOS_RESTRINGIBLES[recurso as Recurso], campo);

export interface Restriccion {
  organizacion_id: number;
  recurso: string;
  campo: string;
  ver: Permiso | null;
  cambiar: Permiso | null;
}

/**
 * Las restricciones que valen en una organización: para cada campo, la puesta en la más cercana de su cadena
 * (`cadena` va de ella hacia arriba). Una organización de debajo puede poner la suya, más o menos estricta.
 */
export function vigentes(todas: readonly Restriccion[], cadena: readonly number[]): Restriccion[] {
  const salida = new Map<string, Restriccion>();
  for (const id of [...cadena].reverse())
    for (const r of todas) if (r.organizacion_id === id) salida.set(`${r.recurso}.${r.campo}`, r);
  return [...salida.values()];
}

export const puedeVer = (permisos: readonly Permiso[], r: Pick<Restriccion, 'ver'> | undefined): boolean =>
  !r?.ver || permisos.includes(r.ver);

/** Para cambiar un campo hay que poder verlo y, si se pide, tener el permiso de cambiarlo. */
export const puedeCambiar = (permisos: readonly Permiso[], r: Pick<Restriccion, 'ver' | 'cambiar'> | undefined) =>
  puedeVer(permisos, r) && (!r?.cambiar || permisos.includes(r.cambiar));

/** Lo que la persona no puede ver o no puede cambiar de un recurso. */
export interface Limites {
  ocultos: string[];
  fijos: string[];
}

export function limitesDe(recurso: Recurso, restricciones: readonly Restriccion[], permisos: readonly Permiso[]) {
  const deEste = restricciones.filter((r) => r.recurso === recurso);
  return {
    ocultos: deEste.filter((r) => !puedeVer(permisos, r)).map((r) => r.campo),
    fijos: deEste.filter((r) => !puedeCambiar(permisos, r)).map((r) => r.campo),
  } satisfies Limites;
}

const vacioDe = (recurso: Recurso, campo: string): string | null =>
  (CAMPOS_RESTRINGIBLES[recurso] as Record<string, { vacio: string | null }>)[campo]?.vacio ?? null;

/** Deja vacíos los campos que no puede ver. */
export function ocultar<T extends object>(recurso: Recurso, filas: readonly T[], l: Limites): T[] {
  if (!l.ocultos.length) return [...filas];
  return filas.map((f) => {
    const copia = { ...f } as Record<string, unknown>;
    for (const k of l.ocultos) if (k in copia) copia[k] = vacioDe(recurso, k);
    return copia as T;
  });
}

/**
 * Comprueba lo que se quiere guardar. Un campo que no puede cambiar se queda como estaba si llega igual a lo que se
 * le enseñó (su valor, o vacío si no lo ve); si llega otra cosa, 403, también si es el valor de verdad sin verlo. En un alta (`actual` null) solo puede llegar
 * vacío. Devuelve los valores con los que se guarda.
 */
export function comprobarEscritura<T extends Record<string, unknown>>(
  recurso: Recurso,
  nuevo: T,
  actual: Partial<Record<string, unknown>> | null,
  l: Limites,
): T {
  const salida: Record<string, unknown> = { ...nuevo };
  for (const k of l.fijos) {
    if (!(k in salida)) continue;
    const vacio = vacioDe(recurso, k);
    const igual = (a: unknown, b: unknown) =>
      (a ?? null) === (b ?? null) || (a === '' && b === null) || (a === null && b === '');
    // Solo se compara con lo que se le enseñó: si no lo ve, con vacío (comparar con el valor de verdad le dejaría
    // adivinarlo probando).
    const visto = actual === null || l.ocultos.includes(k) ? vacio : actual[k];
    if (igual(salida[k], visto)) {
      salida[k] = actual === null ? vacio : actual[k];
      continue;
    }
    const nombre = (CAMPOS_RESTRINGIBLES[recurso] as Record<string, { nombre: string }>)[k]?.nombre ?? k;
    fail(403, `«${nombre}» está restringido: no lo puedes cambiar`);
  }
  return salida as T;
}
