import { fail } from '../../../shared/errors.ts';

/**
 * Análisis de causa raíz de una avería, sin base de datos. Dos métodos clásicos de calidad:
 * - Los 5 porqués: preguntar «¿por qué?» encadenando cada respuesta hasta llegar a una causa sobre la que se pueda
 *   actuar (Ohno, T., «Toyota Production System», 1988). Se guardan de 1 a 7 porqués.
 * - El diagrama de causa y efecto (Ishikawa, K., «Guide to Quality Control», 1976), con las causas agrupadas en las
 *   «6 M»: mano de obra, método, máquina, material, medición y medio ambiente.
 * La ISO 14224:2016 (anexo B) separa además el modo de fallo (lo que se ve) de la causa (por qué pasa), que es lo que
 * persigue este análisis.
 */

export const METODOS = ['5porques', 'ishikawa'] as const;
export const ESTADOS_ANALISIS = ['abierto', 'cerrado'] as const;
export const ESTADOS_ACCION = ['pendiente', 'en_curso', 'hecha', 'descartada'] as const;
export const EFICACIAS = ['', 'eficaz', 'no_eficaz'] as const;
export const SEIS_M = ['mano_obra', 'metodo', 'maquina', 'material', 'medicion', 'medio_ambiente'] as const;
export type SeisM = (typeof SEIS_M)[number];
export type Ishikawa = Record<SeisM, string[]>;

const MAX_PORQUES = 7;
const MAX_CAUSAS = 10;

/** Los porqués: una lista de textos sin vacíos, de 0 a 7. */
export function leerPorques(v: unknown): string[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) fail(400, 'Los porqués no son válidos');
  const lista = v.map((x) => (typeof x === 'string' ? x.trim().slice(0, 300) : '')).filter(Boolean);
  if (lista.length > MAX_PORQUES) fail(400, `Como mucho ${MAX_PORQUES} porqués`);
  return lista;
}

/** Las causas por cada M. Las M que no llegan se quedan vacías; las que no existen, 400. */
export function leerIshikawa(v: unknown): Ishikawa {
  const vacio = Object.fromEntries(SEIS_M.map((m) => [m, [] as string[]])) as Ishikawa;
  if (v === undefined || v === null) return vacio;
  if (typeof v !== 'object' || Array.isArray(v)) fail(400, 'El diagrama de causa y efecto no es válido');
  for (const [m, causas] of Object.entries(v)) {
    if (!(SEIS_M as readonly string[]).includes(m)) fail(400, `«${m}» no es una de las 6 M`);
    if (!Array.isArray(causas)) fail(400, 'El diagrama de causa y efecto no es válido');
    const lista = causas.map((x) => (typeof x === 'string' ? x.trim().slice(0, 200) : '')).filter(Boolean);
    if (lista.length > MAX_CAUSAS) fail(400, `Como mucho ${MAX_CAUSAS} causas por cada M`);
    vacio[m as SeisM] = lista;
  }
  return vacio;
}

/** Lo guardado en la base de datos, de vuelta a su forma. Si el JSON está roto, vacío (no se pierde la pantalla). */
export function ishikawaGuardado(texto: string): Ishikawa {
  try {
    return leerIshikawa(JSON.parse(texto));
  } catch {
    return leerIshikawa(null);
  }
}
