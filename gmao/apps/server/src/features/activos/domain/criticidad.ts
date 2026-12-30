import { fail } from '../../../shared/errors.ts';
import { optionalInteger, optionalNumber, text } from '../../../shared/http.ts';

/**
 * Criticidad con criterios, sin base de datos (ADR 0027). Cada criterio se puntúa de 1 (sin importancia) a 5 (muy grave)
 * y se hace la media ponderada con los pesos: Σ(peso × puntos) / Σ(peso). Los pesos y los límites son un convenio de cada
 * organización: no los fija ninguna norma. Un criterio con veto hace crítica la máquina por sí solo, para que una
 * consecuencia grave no se esconda en la media.
 */
export const NIVELES = ['baja', 'media', 'alta', 'critica'] as const;
export type Nivel = (typeof NIVELES)[number];

export interface Criterio {
  clave: string;
  nombre: string;
  peso: number;
  /** Desde cuántos puntos la máquina es crítica diga lo que diga la media; null si nunca. */
  veto: number | null;
}
export interface Metodo {
  criterios: Criterio[];
  /** Desde qué media es media, alta o crítica. */
  limites: { media: number; alta: number; critica: number };
}

export const METODO_INICIAL: Metodo = {
  criterios: [
    { clave: 'seguridad', nombre: 'Seguridad de las personas', peso: 25, veto: 5 },
    { clave: 'ambiente', nombre: 'Medio ambiente', peso: 15, veto: 5 },
    { clave: 'produccion', nombre: 'Producción o servicio', peso: 25, veto: null },
    { clave: 'calidad', nombre: 'Calidad', peso: 15, veto: null },
    { clave: 'coste', nombre: 'Coste de la avería', peso: 10, veto: null },
    { clave: 'redundancia', nombre: 'Falta de alternativa', peso: 10, veto: null },
  ],
  limites: { media: 2, alta: 3, critica: 4 },
};

/** Criterios que no se quitan: son los que toda evaluación tiene que mirar. */
const FIJOS = METODO_INICIAL.criterios.map((x) => x.clave);

export function leerMetodo(b: { criterios?: unknown; limites?: unknown }): Metodo {
  const lista = Array.isArray(b.criterios) ? (b.criterios as Record<string, unknown>[]) : [];
  if (lista.length > 12) fail(400, 'Como mucho, 12 criterios');
  const criterios = lista.map((x) => {
    const clave = text(x?.clave, 'la clave del criterio', 40);
    if (!/^[a-z0-9_]+$/.test(clave)) fail(400, 'La clave de un criterio solo lleva minúsculas, números y guion bajo');
    return {
      clave,
      nombre: text(x.nombre, 'el nombre del criterio', 80),
      peso: optionalNumber(x.peso, 'Peso', 0, 100) ?? fail(400, 'Falta el peso de un criterio'),
      veto: optionalInteger(x.veto, 'Puntos que la hacen crítica', 2, 5),
    };
  });
  const claves = new Set(criterios.map((x) => x.clave));
  if (claves.size !== criterios.length) fail(400, 'Hay dos criterios iguales');
  if (FIJOS.some((f) => !claves.has(f)))
    fail(400, 'No se puede quitar un criterio de los de siempre: ponle peso 0 si no quieres que cuente');
  if (!criterios.some((x) => x.peso > 0)) fail(400, 'Algún criterio tiene que tener peso');
  if (criterios.find((x) => x.clave === 'seguridad')!.veto === null)
    fail(400, 'La seguridad de las personas tiene que poder hacer crítica una máquina por sí sola');
  const l = (b.limites ?? {}) as Record<string, unknown>;
  const limite = (k: string) => optionalNumber(l[k], 'Límite', 1, 5) ?? fail(400, 'Faltan los límites de los niveles');
  const limites = { media: limite('media'), alta: limite('alta'), critica: limite('critica') };
  if (!(limites.media < limites.alta && limites.alta < limites.critica))
    fail(400, 'Los límites tienen que ir de menor a mayor');
  return { criterios, limites };
}

/** Los puntos de cada criterio. Lo que no se sabe no se inventa: hay que puntuarlos todos. */
export function leerPuntos(m: Metodo, v: unknown): Record<string, number> {
  const p = (typeof v === 'object' && v !== null ? v : {}) as Record<string, unknown>;
  return Object.fromEntries(
    m.criterios.map((x) => [
      x.clave,
      optionalInteger(p[x.clave], x.nombre, 1, 5) ?? fail(400, `Falta puntuar «${x.nombre}»`),
    ]),
  );
}

export function evaluar(m: Metodo, puntos: Record<string, number>): { media: number; nivel: Nivel; por_veto: string } {
  const suma = m.criterios.reduce((n, x) => n + x.peso, 0);
  const exacta = m.criterios.reduce((n, x) => n + x.peso * puntos[x.clave]!, 0) / suma;
  // Se redondea antes de comparar: así el nivel siempre cuadra con la media que se enseña.
  const media = Math.round(exacta * 100) / 100;
  const veto = m.criterios.filter((x) => x.veto !== null && puntos[x.clave]! >= x.veto).map((x) => x.nombre);
  const { limites: l } = m;
  const nivel =
    veto.length || media >= l.critica ? 'critica' : media >= l.alta ? 'alta' : media >= l.media ? 'media' : 'baja';
  return { media, nivel, por_veto: veto.join(', ') };
}

/** La letra de la ficha, que es la que usan las listas y los indicadores. */
export const LETRA = { critica: 'A', alta: 'A', media: 'B', baja: 'C' } as const satisfies Record<Nivel, string>;
