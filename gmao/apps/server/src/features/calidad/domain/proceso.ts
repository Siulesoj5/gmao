/**
 * Control estadístico de un proceso, sin base de datos: límites, señales y capacidad.
 *
 * - Gráficos y límites a tres sigmas: ISO 7870-2:2013 (Shewhart). Los límites de control salen de los datos; los que se
 *   piden a la pieza no intervienen en ellos.
 * - Señales: pruebas de L. S. Nelson, «The Shewhart Control Chart: Tests for Special Causes», Journal of Quality
 *   Technology 16(4), 1984.
 * - Capacidad: ISO 22514-2:2017 (proceso) e ISO 22514-3:2020 (máquina).
 * - Normalidad: Anderson-Darling con media y desviación estimadas, D'Agostino y Stephens, «Goodness-of-Fit
 *   Techniques», 1986, tabla 4.9.
 */

export const GRAFICOS = ['x_mr', 'x_r', 'x_s', 'p', 'np', 'c', 'u'] as const;
export type Grafico = (typeof GRAFICOS)[number];
export const REGLAS_SENAL = ['fuera', 'nueve', 'seis', 'dos_de_tres', 'cuatro_de_cinco'] as const;
export type ReglaSenal = (typeof REGLAS_SENAL)[number];
export const AVISOS_CAPACIDAD = ['pocos', 'inestable', 'no_normal', 'dependiente'] as const;
export type AvisoCapacidad = (typeof AVISOS_CAPACIDAD)[number];

/** Los que se hacen con medidas. Los demás cuentan malas o defectos. */
export const esDeMedidas = (g: Grafico): boolean => g === 'x_mr' || g === 'x_r' || g === 'x_s';
/** Los que necesitan saber de cuántas se cuenta en cada punto. */
export const llevaTamano = (g: Grafico): boolean => g === 'p' || g === 'u';

/** Media y desviación del recorrido de n valores normales, en sigmas. */
const RECORRIDO: Record<number, readonly [d2: number, d3: number]> = {
  2: [1.1284, 0.8525],
  3: [1.6926, 0.8884],
  4: [2.0588, 0.8798],
  5: [2.3259, 0.8641],
  6: [2.5344, 0.848],
  7: [2.7044, 0.8332],
  8: [2.8472, 0.8198],
  9: [2.97, 0.8078],
  10: [3.0775, 0.7971],
};
/** Lo que se queda corta la desviación típica de n valores: √(2/(n−1))·Γ(n/2)/Γ((n−1)/2). */
export function c4(n: number): number {
  let g = 1 / Math.sqrt(Math.PI);
  for (let k = 2; k < n; k++) g = (k - 1) / (2 * g);
  return Math.sqrt(2 / (n - 1)) * g;
}

export interface Dato {
  subgrupo: number;
  valor: number;
  /** De cuántas se ha contado, en los gráficos que lo llevan. */
  tamano: number | null;
  excluido: boolean;
}
/** De dónde salen los límites: el centro y la sigma del proceso (nula en los gráficos que cuentan). */
export interface Base {
  centro: number;
  sigma: number | null;
}
export interface Punto {
  subgrupo: number;
  valor: number;
  lic: number;
  lsc: number;
  excluido: boolean;
  senales: ReglaSenal[];
}
export interface Carta {
  centro: number;
  puntos: Punto[];
}

const media = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
const desviacion = (xs: readonly number[]) => {
  const m = media(xs);
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
};
const recorrido = (xs: readonly number[]) => Math.max(...xs) - Math.min(...xs);

interface Grupo {
  subgrupo: number;
  valores: number[];
  tamano: number;
  excluido: boolean;
}
function agrupar(datos: readonly Dato[]): Grupo[] {
  const m = new Map<number, Grupo>();
  for (const d of datos) {
    const g = m.get(d.subgrupo);
    if (g) {
      g.valores.push(d.valor);
      g.excluido ||= d.excluido;
    } else
      m.set(d.subgrupo, {
        ...{ subgrupo: d.subgrupo, valores: [d.valor], tamano: d.tamano ?? 1, excluido: d.excluido },
      });
  }
  return [...m.values()].sort((a, b) => a.subgrupo - b.subgrupo);
}

/** El centro y la sigma que dan los datos que cuentan. `null`: todavía no hay bastantes. */
export function calcularBase(datos: readonly Dato[], grafico: Grafico, tamano: number): Base | null {
  const g = agrupar(datos).filter((x) => !x.excluido);
  if (g.length < 2) return null;
  const todos = g.flatMap((x) => x.valores);
  if (grafico === 'x_mr') {
    const saltos = todos.slice(1).map((x, i) => Math.abs(x - todos[i]!));
    return { centro: media(todos), sigma: media(saltos) / RECORRIDO[2]![0] };
  }
  if (grafico === 'x_r')
    return { centro: media(todos), sigma: media(g.map((x) => recorrido(x.valores))) / RECORRIDO[tamano]![0] };
  if (grafico === 'x_s')
    return { centro: media(todos), sigma: media(g.map((x) => desviacion(x.valores))) / c4(tamano) };
  const suma = todos.reduce((s, x) => s + x, 0);
  if (grafico === 'c') return { centro: suma / g.length, sigma: null };
  // p y u, por el total mirado; np, por piezas de la muestra fija.
  const miradas = grafico === 'np' ? g.length * tamano : g.reduce((s, x) => s + x.tamano, 0);
  return { centro: suma / miradas, sigma: null };
}

/** Desviación de cada punto en los gráficos que cuentan. En `np` y `c`, del número; en `p` y `u`, de la proporción. */
function deConteo(grafico: Grafico, centro: number, n: number): { centro: number; error: number } {
  if (grafico === 'p') return { centro, error: Math.sqrt((centro * (1 - centro)) / n) };
  if (grafico === 'np') return { centro: centro * n, error: Math.sqrt(n * centro * (1 - centro)) };
  return { centro, error: Math.sqrt(centro / (grafico === 'u' ? n : 1)) };
}

/** Marca el último punto de cada racha. Los apartados no cuentan ni cortan la racha. */
function senalar(puntos: Punto[], z: readonly number[], reglas: readonly ReglaSenal[]): void {
  const vivos = puntos.flatMap((p, i) => (p.excluido ? [] : [{ p, z: z[i]! }]));
  const quiere = new Set(reglas);
  vivos.forEach(({ p, z: actual }, i) => {
    const ultimos = (n: number) => (i + 1 >= n ? vivos.slice(i + 1 - n, i + 1) : []);
    const lado = Math.sign(actual);
    const pasan = (n: number, k: number) => ultimos(n).filter((x) => x.z * lado > k).length;
    // Un resto de los decimales binarios no puede hacer que un punto justo en el límite salga fuera.
    if (quiere.has('fuera') && Math.abs(actual) > 3 + 1e-9) p.senales.push('fuera');
    if (lado === 0) return;
    if (quiere.has('nueve') && pasan(9, 0) === 9) p.senales.push('nueve');
    if (quiere.has('seis')) {
      const u = ultimos(6).map((x) => x.p.valor);
      const pasos = u.slice(1).map((x, j) => Math.sign(x - u[j]!));
      if (pasos.length === 5 && (pasos.every((s) => s === 1) || pasos.every((s) => s === -1))) p.senales.push('seis');
    }
    if (quiere.has('dos_de_tres') && actual * lado > 2 && pasan(3, 2) >= 2) p.senales.push('dos_de_tres');
    if (quiere.has('cuatro_de_cinco') && actual * lado > 1 && pasan(5, 1) >= 4) p.senales.push('cuatro_de_cinco');
  });
}

/** Los dos gráficos, el del valor y el de cuánto varía. En los que cuentan solo hay uno. */
export function cartas(
  datos: readonly Dato[],
  grafico: Grafico,
  tamano: number,
  base: Base,
  reglas: readonly ReglaSenal[],
): { principal: Carta; variacion: Carta | null } {
  const g = agrupar(datos);
  const hacer = (xs: { g: Grupo; valor: number; centro: number; error: number }[], cuales: readonly ReglaSenal[]) => {
    const puntos = xs.map((x): Punto => ({
      ...{ subgrupo: x.g.subgrupo, valor: x.valor, lic: x.centro - 3 * x.error, lsc: x.centro + 3 * x.error },
      ...{ excluido: x.g.excluido, senales: [] },
    }));
    senalar(
      puntos,
      xs.map((x) => (x.error > 0 ? (x.valor - x.centro) / x.error : 0)),
      cuales,
    );
    return puntos;
  };
  const sinNegativos = (ps: Punto[]) => ps.map((p) => ({ ...p, lic: Math.max(0, p.lic) }));

  if (!esDeMedidas(grafico)) {
    const puntos = g.map((x) => {
      const n = grafico === 'np' ? tamano : x.tamano;
      return { g: x, valor: x.valores[0]! / (llevaTamano(grafico) ? n : 1), ...deConteo(grafico, base.centro, n) };
    });
    return {
      principal: {
        centro: deConteo(grafico, base.centro, tamano).centro,
        puntos: sinNegativos(hacer(puntos, reglas)).map((p) =>
          grafico === 'p' ? { ...p, lsc: Math.min(1, p.lsc) } : p,
        ),
      },
      variacion: null,
    };
  }
  const sigma = base.sigma!;
  const n = grafico === 'x_mr' ? 1 : tamano;
  const principal = hacer(
    g.map((x) => ({ g: x, valor: media(x.valores), centro: base.centro, error: sigma / Math.sqrt(n) })),
    reglas,
  );
  const [d2, d3] = RECORRIDO[grafico === 'x_r' ? tamano : 2]!;
  const [centro, error] =
    grafico === 'x_s' ? [c4(tamano) * sigma, sigma * Math.sqrt(1 - c4(tamano) ** 2)] : [d2 * sigma, d3 * sigma];
  // El salto de cada valor va desde el anterior que cuenta.
  let previo: number | null = null;
  const vars = g.flatMap((x) => {
    let valor: number;
    if (grafico === 'x_mr') {
      if (x.excluido || previo === null) {
        if (!x.excluido) previo = x.valores[0]!;
        return [];
      }
      valor = Math.abs(x.valores[0]! - previo);
      previo = x.valores[0]!;
    } else valor = grafico === 'x_r' ? recorrido(x.valores) : desviacion(x.valores);
    return [{ g: x, valor, centro, error }];
  });
  return {
    principal: { centro: base.centro, puntos: principal },
    variacion: {
      centro,
      puntos: sinNegativos(
        hacer(
          vars,
          reglas.filter((r) => r === 'fuera'),
        ),
      ),
    },
  };
}

/** Probabilidad acumulada de la normal: serie de Marsaglia (2004), exacta hasta la precisión del ordenador. */
export function normal(x: number): number {
  if (x < -8) return 0;
  if (x > 8) return 1;
  let s = x;
  let t = 0;
  let b = x;
  for (let i = 3; s !== t; i += 2) {
    t = s;
    b *= (x * x) / i;
    s += b;
  }
  return 0.5 + s * Math.exp(-0.5 * x * x - Math.log(2 * Math.PI) / 2);
}

/** Anderson-Darling: la probabilidad de ver algo así si los datos fueran normales. Por debajo de 0,05, no lo parecen. */
export function normalidad(valores: readonly number[]): { a2: number; p: number } | null {
  const n = valores.length;
  if (n < 8) return null;
  const s = desviacion(valores);
  if (!(s > 0)) return null;
  const m = media(valores);
  // Más allá de ocho sigmas el logaritmo se dispararía.
  const f = [...valores].sort((a, b) => a - b).map((x) => Math.min(1 - 1e-15, Math.max(1e-15, normal((x - m) / s))));
  const suma = f.reduce((t, x, i) => t + (2 * i + 1) * (Math.log(x) + Math.log(1 - f[n - 1 - i]!)), 0);
  const a2 = -n - suma / n;
  const a = a2 * (1 + 0.75 / n + 2.25 / n ** 2);
  const p =
    a < 0.2
      ? 1 - Math.exp(-13.436 + 101.14 * a - 223.73 * a * a)
      : a < 0.34
        ? 1 - Math.exp(-8.318 + 42.796 * a - 59.938 * a * a)
        : a < 0.6
          ? Math.exp(0.9177 - 4.279 * a - 1.38 * a * a)
          : a <= 13
            ? Math.exp(1.2937 - 5.709 * a + 0.0186 * a * a)
            : 0;
  return { a2, p };
}

export interface Capacidad {
  n: number;
  media: number;
  minimo: number;
  maximo: number;
  /** La de dentro de cada grupo (corto plazo) y la de todos juntos. */
  sigma_dentro: number;
  sigma_total: number;
  cp: number | null;
  cpk: number | null;
  pp: number | null;
  ppk: number | null;
  normalidad: { a2: number; p: number } | null;
  avisos: AvisoCapacidad[];
}

/**
 * Cuánto cabe el proceso en lo que se pide. Con un solo límite no hay Cp, solo Cpk. Los avisos dicen por qué los números
 * no bastan para darlo por bueno: hacen falta 100 valores (50 en un estudio de máquina), sin señales, normales y sin
 * que cada uno dependa del anterior.
 */
export function capacidad(
  datos: readonly Dato[],
  grafico: Grafico,
  tamano: number,
  limites: { min: number | null; max: number | null },
  deMaquina: boolean,
): Capacidad | null {
  if (!esDeMedidas(grafico)) return null;
  const vivos = datos.filter((d) => !d.excluido);
  const base = calcularBase(datos, grafico, tamano);
  if (!base) return null;
  const xs = agrupar(vivos).flatMap((g) => g.valores);
  const [m, total, dentro] = [media(xs), desviacion(xs), base.sigma!];
  const { min, max } = limites;
  const ancho = (s: number) => (min === null || max === null || !(s > 0) ? null : (max - min) / (6 * s));
  const lado = (s: number) =>
    !(s > 0) || (min === null && max === null)
      ? null
      : Math.min(max === null ? Infinity : (max - m) / (3 * s), min === null ? Infinity : (m - min) / (3 * s));
  const { principal, variacion } = cartas(datos, grafico, tamano, base, REGLAS_SENAL.slice(0, 3));
  const inestable = [...principal.puntos, ...(variacion?.puntos ?? [])].some((p) => p.senales.length);
  const prueba = normalidad(xs);
  // Autocorrelación entre vecinos, comparada con la banda aproximada del 95 % (±2/√n).
  const medias = principal.puntos.filter((p) => !p.excluido).map((p) => p.valor);
  const centro = media(medias);
  const den = medias.reduce((s, x) => s + (x - centro) ** 2, 0);
  const r1 = den > 0 ? medias.slice(1).reduce((s, x, i) => s + (x - centro) * (medias[i]! - centro), 0) / den : 0;
  const avisos: AvisoCapacidad[] = [];
  if (xs.length < (deMaquina ? 50 : 100)) avisos.push('pocos');
  if (inestable) avisos.push('inestable');
  if (prueba && prueba.p < 0.05) avisos.push('no_normal');
  if (medias.length >= 8 && Math.abs(r1) > 2 / Math.sqrt(medias.length)) avisos.push('dependiente');
  return {
    ...{ n: xs.length, media: m, minimo: Math.min(...xs), maximo: Math.max(...xs) },
    ...{ sigma_dentro: dentro, sigma_total: total },
    ...{ cp: ancho(dentro), cpk: lado(dentro), pp: ancho(total), ppk: lado(total) },
    ...{ normalidad: prueba, avisos },
  };
}
