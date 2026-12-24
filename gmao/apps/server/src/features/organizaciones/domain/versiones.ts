import { fail } from '../../../shared/errors.ts';
import {
  AJUSTES,
  type CategoriaParametro,
  type ClaveAjuste,
  CLAVES_AJUSTE,
  type DefinicionAjuste,
  esClaveAjuste,
  esModulo,
  type Modulo,
  MODULOS,
  NOMBRES_MODULOS,
  type ValorPuesto,
} from './herencia.ts';

/**
 * Versiones de la configuración de una organización, cambios de riesgo y plantillas. Reglas sin base de datos.
 *
 * El «estado» de una configuración es lo puesto en la propia organización (no lo heredado): restaurar una versión o
 * aplicar una plantilla es volver a poner esos valores, y lo que imponga una organización de arriba sigue mandando.
 */

export interface Puesto<V> {
  valor: V;
  obligatorio: boolean;
}
export interface EstadoConfiguracion {
  modulos: Partial<Record<Modulo, Puesto<boolean>>>;
  ajustes: Partial<Record<ClaveAjuste, Puesto<string>>>;
}

/** Lo que se pide cambiar: igual que el cuerpo de PUT /api/organizaciones/:id/configuracion. */
export interface Peticion {
  modulos?: Record<string, boolean | null>;
  ajustes?: Record<string, string | number | boolean | null>;
  obligatorios?: Record<string, boolean>;
}

/** Una diferencia entre dos estados. `null` en un lado: ahí no estaba puesto (se heredaba). */
export interface Diferencia {
  tipo: 'modulo' | 'ajuste';
  clave: string;
  nombre: string;
  antes: Puesto<boolean | string> | null;
  despues: Puesto<boolean | string> | null;
}

export const estadoVacio = (): EstadoConfiguracion => ({ modulos: {}, ajustes: {} });

/** Lo puesto en una organización, sacado de todo lo puesto en todas. */
export function estadoPropio(
  organizacionId: number,
  modulos: readonly ValorPuesto<Modulo, boolean>[],
  ajustes: readonly ValorPuesto<ClaveAjuste, string>[],
): EstadoConfiguracion {
  const out = estadoVacio();
  for (const m of modulos)
    if (m.organizacion_id === organizacionId) out.modulos[m.clave] = { valor: m.valor, obligatorio: !!m.obligatorio };
  for (const a of ajustes)
    if (a.organizacion_id === organizacionId) out.ajustes[a.clave] = { valor: a.valor, obligatorio: !!a.obligatorio };
  return out;
}

/**
 * Lee un estado guardado (JSON) quedándose solo con lo que sigue existiendo: si un módulo o un ajuste desaparece del
 * programa, una versión vieja no lo resucita.
 */
export function leerEstado(json: string): EstadoConfiguracion {
  const out = estadoVacio();
  let crudo: unknown;
  try {
    crudo = JSON.parse(json);
  } catch {
    return out;
  }
  const o = (crudo ?? {}) as { modulos?: Record<string, unknown>; ajustes?: Record<string, unknown> };
  for (const [k, v] of Object.entries(o.modulos ?? {})) {
    const p = v as Partial<Puesto<unknown>> | null;
    if (esModulo(k) && p && typeof p.valor === 'boolean')
      out.modulos[k] = { valor: p.valor, obligatorio: !!p.obligatorio };
  }
  for (const [k, v] of Object.entries(o.ajustes ?? {})) {
    const p = v as Partial<Puesto<unknown>> | null;
    if (esClaveAjuste(k) && p && typeof p.valor === 'string')
      out.ajustes[k] = { valor: p.valor, obligatorio: !!p.obligatorio };
  }
  return out;
}

const igual = (a: Puesto<unknown> | null | undefined, b: Puesto<unknown> | null | undefined) =>
  (a ?? null) === (b ?? null) || (!!a && !!b && a.valor === b.valor && a.obligatorio === b.obligatorio);

/** Lo que cambia de un estado a otro, módulo a módulo y ajuste a ajuste, en el orden del catálogo. */
export function diferencias(antes: EstadoConfiguracion, despues: EstadoConfiguracion): Diferencia[] {
  const out: Diferencia[] = [];
  for (const m of NOMBRES_MODULOS) {
    const a = antes.modulos[m] ?? null;
    const d = despues.modulos[m] ?? null;
    if (!igual(a, d)) out.push({ tipo: 'modulo', clave: m, nombre: MODULOS[m].nombre, antes: a, despues: d });
  }
  for (const k of CLAVES_AJUSTE) {
    const a = antes.ajustes[k] ?? null;
    const d = despues.ajustes[k] ?? null;
    if (!igual(a, d)) out.push({ tipo: 'ajuste', clave: k, nombre: AJUSTES[k].nombre, antes: a, despues: d });
  }
  return out;
}

/**
 * Cómo queda el estado después de una petición ya comprobada (claves que existen y valores normalizados). Un valor
 * `null` quita lo propio; `obligatorios` sin valor cambia solo si se impone a las de debajo.
 */
export function aplicarPeticion(antes: EstadoConfiguracion, p: Peticion): EstadoConfiguracion {
  const out: EstadoConfiguracion = { modulos: { ...antes.modulos }, ajustes: { ...antes.ajustes } };
  const obligatorios = p.obligatorios ?? {};
  for (const [k, v] of Object.entries(p.modulos ?? {})) {
    if (!esModulo(k)) continue;
    if (v === null) delete out.modulos[k];
    else out.modulos[k] = { valor: v, obligatorio: obligatorios[k] ?? out.modulos[k]?.obligatorio ?? false };
  }
  for (const [k, v] of Object.entries(p.ajustes ?? {})) {
    if (!esClaveAjuste(k)) continue;
    if (v === null) delete out.ajustes[k];
    else out.ajustes[k] = { valor: String(v), obligatorio: obligatorios[k] ?? out.ajustes[k]?.obligatorio ?? false };
  }
  for (const [k, v] of Object.entries(obligatorios)) {
    if (k in (p.modulos ?? {}) || k in (p.ajustes ?? {})) continue;
    const actual = esModulo(k) ? out.modulos[k] : esClaveAjuste(k) ? out.ajustes[k] : undefined;
    if (!actual) continue;
    if (esModulo(k)) out.modulos[k] = { ...(actual as Puesto<boolean>), obligatorio: v };
    else out.ajustes[k as ClaveAjuste] = { ...(actual as Puesto<string>), obligatorio: v };
  }
  return out;
}

/**
 * La petición que lleva de un estado a otro: lo que hace restaurar una versión. Con `soloLoDeDestino`, lo que no está
 * en el destino se deja como está (lo que hace aplicar una plantilla, que solo pone sus valores).
 */
export function peticionHacia(
  antes: EstadoConfiguracion,
  destino: EstadoConfiguracion,
  soloLoDeDestino = false,
): Peticion {
  const p: Required<Peticion> = { modulos: {}, ajustes: {}, obligatorios: {} };
  for (const d of diferencias(antes, destino)) {
    if (d.despues === null && soloLoDeDestino) continue;
    const bolsa = d.tipo === 'modulo' ? p.modulos : p.ajustes;
    if (d.despues === null) bolsa[d.clave] = null;
    else {
      bolsa[d.clave] = d.despues.valor as never;
      p.obligatorios[d.clave] = d.despues.obligatorio;
    }
  }
  return p;
}

/**
 * Si un cambio es de riesgo alto: apagar un módulo, cambiar un ajuste de riesgo alto o cambiar lo que se impone a las
 * organizaciones de debajo (afecta a otras organizaciones). Devuelve por qué, para decírselo a quien lo pide.
 */
export function motivosDeRiesgo(cambios: readonly Diferencia[]): string[] {
  const out: string[] = [];
  for (const d of cambios) {
    if (d.tipo === 'modulo' && d.despues?.valor === false && d.antes?.valor !== false) out.push(`apagar «${d.nombre}»`);
    else if (d.tipo === 'ajuste' && (AJUSTES[d.clave as ClaveAjuste] as DefinicionAjuste).riesgo === 'alto')
      out.push(`cambiar «${d.nombre}»`);
    if ((d.antes?.obligatorio ?? false) !== (d.despues?.obligatorio ?? false))
      out.push(`${d.despues?.obligatorio ? 'imponer' : 'dejar de imponer'} «${d.nombre}» a las de debajo`);
  }
  return [...new Set(out)];
}

/**
 * Rechaza cambiar un parámetro técnico fuera de la organización central o sin `ajustes.gestionar`. La categoría de
 * cada ajuste sale del catálogo; se puede dar otra para probar la regla.
 */
export function comprobarCategoria(
  cambios: readonly Diferencia[],
  puedeTecnicos: boolean,
  categoriaDe: (clave: string) => CategoriaParametro | undefined = (k) =>
    esClaveAjuste(k) ? (AJUSTES[k] as DefinicionAjuste).categoria : undefined,
): void {
  if (puedeTecnicos) return;
  for (const d of cambios)
    if (d.tipo === 'ajuste' && categoriaDe(d.clave) === 'tecnico')
      fail(403, `«${d.nombre}» es un parámetro técnico: solo se cambia desde la organización central`);
}

/** Lo que cambia, en una línea y con los nombres del catálogo, para la auditoría y la lista de cambios pendientes. */
export function resumen(cambios: readonly Diferencia[]): string {
  const valor = (p: Puesto<boolean | string> | null, clave: string) => {
    if (p === null) return 'heredado';
    const siNo = esClaveAjuste(clave) && (AJUSTES[clave] as DefinicionAjuste).tipo === 'si_no';
    const v = typeof p.valor === 'boolean' ? (p.valor ? 'sí' : 'no') : siNo ? (p.valor === '1' ? 'sí' : 'no') : p.valor;
    return `${v}${p.obligatorio ? ' (obligatorio)' : ''}`;
  };
  return cambios.map((d) => `${d.nombre}: ${valor(d.antes, d.clave)} → ${valor(d.despues, d.clave)}`).join('; ');
}

/** Días como mucho entre hoy y la fecha de efecto de un cambio programado. */
export const DIAS_MAXIMOS_PROGRAMADO = 365;

/** Comprueba la fecha de efecto de un cambio programado: futura y como mucho a un año. */
export function comprobarFechaEfecto(fecha: string, hoy: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(Date.parse(`${fecha}T00:00:00Z`)))
    fail(400, 'La fecha de efecto es una fecha (AAAA-MM-DD)');
  if (fecha <= hoy) fail(400, 'La fecha de efecto es a partir de mañana; para hoy, aplica el cambio sin fecha');
  const limite = new Date(Date.parse(`${hoy}T00:00:00Z`) + DIAS_MAXIMOS_PROGRAMADO * 86_400_000).toISOString();
  if (fecha > limite.slice(0, 10))
    fail(400, `La fecha de efecto es como mucho dentro de ${DIAS_MAXIMOS_PROGRAMADO} días`);
}

/** Estados de un cambio guardado y lo que se puede hacer con él. */
export const ESTADOS_CAMBIO = ['pendiente', 'aprobado', 'aplicado', 'rechazado', 'anulado', 'fallido'] as const;
export type EstadoCambio = (typeof ESTADOS_CAMBIO)[number];
export const CAMBIO_ABIERTO: readonly EstadoCambio[] = ['pendiente', 'aprobado'];

/** Quien aprueba o rechaza un cambio es otra persona distinta de quien lo pidió. */
export function comprobarRevisor(solicitante: number, revisor: number): void {
  if (solicitante === revisor) fail(409, 'Un cambio de riesgo lo aprueba o lo rechaza otra persona, no quien lo pidió');
}
