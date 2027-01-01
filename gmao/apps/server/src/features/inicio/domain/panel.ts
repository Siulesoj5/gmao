import { fail } from '../../../shared/errors.ts';
import type { Modulo } from '../../organizaciones/domain/herencia.ts';
import type { Permiso } from '../../usuarios/domain/roles.ts';

/** Las piezas de «Mi resumen» y qué hace falta para ver cada una. Ver docs/ingenieria/adr/0118-panel-a-medida.md. */
export const BLOQUES = {
  cifras: {},
  por_hacer: {},
  mis_avisos: { permiso: 'ordenes.avisar' },
  preventivo: { permiso: 'preventivo.ver', modulo: 'preventivo' },
  indicadores: { permiso: 'indicadores.ver', modulo: 'indicadores' },
  accesos: {},
  urgentes: { permiso: 'ordenes.ver_todas' },
  maquinas: { permiso: 'activos.ver' },
  documentos: { permiso: 'documentos.ver' },
  calidad: { permiso: 'ordenes.ver_todas', modulo: 'mejora' },
  almacen: { permiso: 'panel.ver', tambien: 'almacen.ver', modulo: 'almacen' },
  pedidos: { permiso: 'almacen.ver', modulo: 'almacen' },
  caducidades: { permiso: 'panel.ver' },
  costes: { permiso: 'panel.ver', tambien: 'costes.ver', modulo: 'costes' },
} as const satisfies Record<string, { permiso?: Permiso; tambien?: Permiso; modulo?: Modulo }>;
export type Bloque = keyof typeof BLOQUES;
export const NOMBRES = Object.keys(BLOQUES) as Bloque[];

/** entero: de lado a lado. ancho: la columna grande. estrecho: la pequeña. */
export const TAMANOS = ['entero', 'ancho', 'estrecho'] as const;
export type Tamano = (typeof TAMANOS)[number];

export interface Pieza {
  bloque: Bloque;
  tamano: Tamano;
  /** Lo ha puesto fijo la organización: cada persona lo puede mover, pero no quitar. */
  fijo: boolean;
}

/** ¿La ve quien tiene estos permisos y estos módulos? */
export function laVe(b: Bloque, permisos: readonly Permiso[], modulos: Partial<Record<Modulo, boolean>>): boolean {
  const p: { permiso?: Permiso; tambien?: Permiso; modulo?: Modulo } = BLOQUES[b];
  return [p.permiso, p.tambien].every((x) => !x || permisos.includes(x)) && (!p.modulo || modulos[p.modulo] === true);
}

/** El panel si nadie ha preparado otro. */
export function deFabrica(permisos: readonly Permiso[]): Pieza[] {
  const soloAvisa = !permisos.includes('ordenes.ejecutar') && !permisos.includes('ordenes.planificar');
  const lista: [Bloque, Tamano][] = [
    ['cifras', 'entero'],
    ['por_hacer', 'ancho'],
    ...(soloAvisa ? ([['mis_avisos', 'ancho']] as [Bloque, Tamano][]) : []),
    ['preventivo', 'ancho'],
    ['indicadores', 'estrecho'],
  ];
  return lista.map(([bloque, tamano]) => ({ bloque, tamano, fijo: false }));
}

/** Comprueba las piezas que se quieren guardar: conocidas y sin repetir. */
export function leerPiezas(v: unknown): Pieza[] {
  if (!Array.isArray(v) || !v.length) return fail(400, 'Deja al menos una cosa en el panel');
  const vistas = new Set<unknown>();
  return v.map((x: { bloque?: unknown; tamano?: unknown; fijo?: unknown } | null) => {
    if (!NOMBRES.includes(x?.bloque as Bloque) || !TAMANOS.includes(x?.tamano as Tamano))
      return fail(400, 'Hay algo en el panel que no existe');
    if (vistas.has(x!.bloque)) return fail(400, 'Hay algo repetido en el panel');
    vistas.add(x!.bloque);
    return { bloque: x!.bloque as Bloque, tamano: x!.tamano as Tamano, fijo: x!.fijo === true };
  });
}

/** Lo guardado, sin lo que ya no exista en esta versión del programa. */
export const piezasDe = (json: string): Pieza[] =>
  (JSON.parse(json) as Pieza[]).filter((x) => NOMBRES.includes(x.bloque) && TAMANOS.includes(x.tamano));

/**
 * Qué plantilla le toca: la de su organización o, si no hay, la de la más cercana por encima (`cadena` va de abajo
 * arriba). En cada una manda la de su perfil sobre la de todos.
 */
export function plantillaPara<P extends { organizacion_id: number; perfil: string }>(
  cadena: readonly number[],
  plantillas: readonly P[],
  rol: string,
): P | null {
  for (const id of cadena)
    for (const perfil of [rol, '']) {
      const p = plantillas.find((x) => x.organizacion_id === id && x.perfil === perfil);
      if (p) return p;
    }
  return null;
}

/** El panel propio con lo que la organización ha puesto fijo: si falta algo, va delante. */
export function conFijos(propio: readonly Pieza[], base: readonly Pieza[]): Pieza[] {
  const fijos = base.filter((x) => x.fijo);
  const esFijo = (b: Bloque) => fijos.some((x) => x.bloque === b);
  return [
    ...fijos.filter((x) => !propio.some((y) => y.bloque === x.bloque)),
    ...propio.map((x) => ({ ...x, fijo: esFijo(x.bloque) })),
  ];
}
