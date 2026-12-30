/**
 * Historial de cambios con los valores de antes y de después (lo que se guarda en `auditoria.cambios`), y la
 * comparación de dos versiones de una misma cosa a partir de ese historial.
 *
 * Un cambio es un campo con su nombre para la pantalla, lo que valía antes y lo que vale después, como texto (o null
 * si estaba vacío). Lo que no ha cambiado no se apunta.
 */
export interface Cambio {
  campo: string;
  nombre: string;
  antes: string | null;
  despues: string | null;
}

/** Cuántos cambios caben en un apunte y cuánto texto de cada valor (lo demás se corta con «…»). */
const MAX_CAMBIOS = 40;
const MAX_VALOR = 200;

const comoTexto = (v: unknown): string | null => {
  if (v === null || v === undefined || v === '') return null;
  const s = typeof v === 'boolean' ? (v ? 'sí' : 'no') : String(v);
  return s.length > MAX_VALOR ? `${s.slice(0, MAX_VALOR - 1)}…` : s;
};

/**
 * Lo que cambia de `antes` a `despues` en los campos de `nombres` (y solo en los que `despues` trae: lo que no se
 * envía no cambia). 1 y true, o 0 y false, cuentan como lo mismo.
 */
export function diferencias(
  antes: Record<string, unknown>,
  despues: Record<string, unknown>,
  nombres: Record<string, string>,
): Cambio[] {
  const igual = (a: unknown, b: unknown) => comoTexto(normal(a)) === comoTexto(normal(b));
  return Object.entries(nombres)
    .filter(([k]) => k in despues && despues[k] !== undefined && !igual(antes[k], despues[k]))
    .map(([campo, nombre]) => ({ campo, nombre, antes: comoTexto(antes[campo]), despues: comoTexto(despues[campo]) }));
}
const normal = (v: unknown) => (v === true ? 1 : v === false ? 0 : v);

/** Para guardar: JSON con, como mucho, 40 cambios. Sin cambios, cadena vacía. */
export const guardarCambios = (c: readonly Cambio[]): string =>
  c.length ? JSON.stringify(c.slice(0, MAX_CAMBIOS)) : '';

/** Lo guardado, de vuelta (lo que no se puede leer, como si no hubiera cambios). */
export function leerCambios(s: string | null | undefined): Cambio[] {
  if (!s) return [];
  try {
    const v: unknown = JSON.parse(s);
    return Array.isArray(v)
      ? v.filter(
          (x): x is Cambio =>
            typeof x === 'object' && x !== null && typeof (x as Cambio).campo === 'string' && 'antes' in x,
        )
      : [];
  } catch {
    return [];
  }
}

/** Una versión del historial: el apunte y sus cambios. */
export interface Version {
  id: number;
  cambios: readonly Cambio[];
}

export interface Comparado {
  campo: string;
  nombre: string;
  /** Lo que valía justo después de la versión `a`, y justo después de la `b`. */
  en_a: string | null;
  en_b: string | null;
  distinto: boolean;
}

/**
 * Compara cómo estaba una cosa justo después de la versión `a` y justo después de la `b`, con su historial (en
 * cualquier orden). Para cada campo que ha cambiado alguna vez: después de una versión vale lo último que se le puso
 * hasta ella; si hasta ella no se había tocado, lo que valía antes de su primer cambio.
 */
export function comparar(historial: readonly Version[], a: number, b: number): Comparado[] {
  const orden = [...historial].sort((x, y) => x.id - y.id);
  const campos = new Map<string, string>();
  for (const v of orden) for (const c of v.cambios) if (!campos.has(c.campo)) campos.set(c.campo, c.nombre);
  const valorTras = (id: number, campo: string): string | null => {
    let valor: string | null | undefined;
    for (const v of orden) {
      const c = v.cambios.find((x) => x.campo === campo);
      if (!c) continue;
      if (v.id <= id) valor = c.despues;
      else if (valor === undefined) return c.antes;
      else break;
    }
    return valor ?? null;
  };
  return [...campos].map(([campo, nombre]) => {
    const en_a = valorTras(a, campo);
    const en_b = valorTras(b, campo);
    return { campo, nombre, en_a, en_b, distinto: en_a !== en_b };
  });
}

/** Los cambios de un campo que quien mira no puede ver, sin sus valores. */
export const sinValores = (c: readonly Cambio[], ocultos: ReadonlySet<string>): (Cambio & { oculto: boolean })[] =>
  c.map((x) => (ocultos.has(x.campo) ? { ...x, antes: null, despues: null, oculto: true } : { ...x, oculto: false }));
