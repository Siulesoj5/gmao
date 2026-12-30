/**
 * Controles de calidad, sin base de datos: qué piezas se miran, si cada medida vale y qué sale del conjunto.
 *
 * - Los límites y la incertidumbre siguen JCGM 106:2012, apartado 8: aceptación simple (8.2) o con banda de guarda
 *   igual a la incertidumbre expandida U (8.3), en la que solo se da por bueno lo que lo es con seguridad.
 * - El muestreo es por atributos, como en la ISO 2859-1: se miran n piezas, se acepta si las malas no pasan de Ac y se
 *   rechaza si llegan a Re. En los planes dobles y múltiples, entre medias se miran más y se cuentan todas juntas.
 *   Las tablas de la norma no se incluyen: cada organización pone las suyas.
 */

export const TIPOS_CARACTERISTICA = ['numero', 'si_no', 'lista', 'texto'] as const;
export const REGLAS = ['simple', 'guarda'] as const;
export const DECISIONES = ['aceptado', 'parcial', 'concesion', 'rechazado'] as const;
export type Resultado = 'conforme' | 'no_conforme' | 'indeterminado';

export interface Caracteristica {
  clave: string;
  nombre: string;
  tipo: (typeof TIPOS_CARACTERISTICA)[number];
  /** Si falla en una sola pieza, el conjunto no vale, admita lo que admita la muestra. */
  critica: boolean;
  metodo: string;
  magnitud: string | null;
  unidad: string;
  nominal: number | null;
  min: number | null;
  max: number | null;
  min_incluido: boolean;
  max_incluido: boolean;
  regla: (typeof REGLAS)[number];
  exige_aparato: boolean;
  opciones: string[];
  buenas: string[];
}
/** Una tanda de piezas. `ac` y `re` son de todo lo mirado hasta ahí, no solo de esa tanda. */
export interface Etapa {
  n: number;
  ac: number;
  re: number;
}
/** De dónde salen los números, si salen de una norma. */
export interface Norma {
  nombre: string;
  nivel: string;
  severidad: '' | 'normal' | 'estricta' | 'reducida';
  aql: number | null;
}
export interface Muestreo {
  modo: 'todo' | 'fija' | 'tabla';
  /** Se cuentan piezas malas, o fallos: una pieza con dos cosas mal son dos. */
  cuenta: 'piezas' | 'fallos';
  norma: Norma | null;
  filas: (Etapa & { hasta: number | null; mas: Etapa[] })[];
}
/** Los guardados antes de haber planes dobles no llevan todos los campos. */
export function completarMuestreo(m: {
  modo: Muestreo['modo'];
  cuenta?: Muestreo['cuenta'];
  norma?: Norma | null;
  filas: { hasta: number | null; n: number; ac: number; re?: number; mas?: Etapa[] }[];
}): Muestreo {
  return {
    ...{ modo: m.modo, cuenta: m.cuenta ?? 'piezas', norma: m.norma ?? null },
    filas: m.filas.map((f) => ({ ...f, re: f.re ?? f.ac + 1, mas: f.mas ?? [] })),
  };
}

/** Qué no cuadra en las tandas de un plan, en palabras, o null. */
export function fallaEnEtapas(etapas: readonly Etapa[]): string | null {
  for (const [i, e] of etapas.entries()) {
    const ultima = i === etapas.length - 1;
    if (ultima && e.re !== e.ac + 1) return 'En la última tanda se acepta o se rechaza, sin nada en medio';
    if (!ultima && e.re < e.ac + 2) return 'Entre aceptar y rechazar tiene que quedar algún número para mirar más';
    const antes = etapas[i - 1];
    if (antes && (e.ac < antes.ac || e.re < antes.re)) return 'Lo que se admite no puede bajar de una tanda a otra';
  }
  return null;
}
export interface Medida {
  pieza: number;
  clave: string;
  resultado: Resultado;
}

/** Quita solo el resto de los decimales binarios (0,1 + 0,2): doce cifras, muchas más de las que da un aparato. */
const limpio = (n: number) => Number(n.toPrecision(12));

/** ¿Está `x` dentro de los límites? Sin límite por un lado, por ese lado vale todo. */
const dentro = (x: number, c: Caracteristica, margen: number): boolean => {
  const abajo = c.min === null ? null : limpio(c.min + margen);
  const arriba = c.max === null ? null : limpio(c.max - margen);
  return (
    (abajo === null || (c.min_incluido ? x >= abajo : x > abajo)) &&
    (arriba === null || (c.max_incluido ? x <= arriba : x < arriba))
  );
};

/** Si una medida vale. Lo que no se ha podido medir (`null`) no es ni bueno ni malo: no se sabe. */
export function evaluar(
  c: Caracteristica,
  m: { valor: number | null; texto: string; incertidumbre: number | null },
): Resultado {
  if (c.tipo === 'texto') return m.texto ? 'conforme' : 'indeterminado';
  if (c.tipo === 'lista') return !m.texto ? 'indeterminado' : c.buenas.includes(m.texto) ? 'conforme' : 'no_conforme';
  if (m.valor === null) return 'indeterminado';
  if (c.tipo === 'si_no') return m.valor === 1 ? 'conforme' : 'no_conforme';
  const x = limpio(m.valor);
  if (c.regla === 'simple') return dentro(x, c, 0) ? 'conforme' : 'no_conforme';
  if (m.incertidumbre === null) return 'indeterminado';
  if (dentro(x, c, m.incertidumbre)) return 'conforme';
  return dentro(x, c, -m.incertidumbre) ? 'indeterminado' : 'no_conforme';
}

/** Las tandas que tocan. `null`: la tabla no llega a esa cantidad. */
export function etapasDe(m: Muestreo, cantidad: number): Etapa[] | null {
  const hay = Math.ceil(cantidad);
  // Si se acaban mirando todas porque hay pocas, no se admite ninguna mala: ya se sabe cuáles son.
  const todas = [{ n: hay, ac: 0, re: 1 }];
  if (m.modo === 'todo') return todas;
  const fila = m.filas.find((f) => f.hasta === null || cantidad <= f.hasta);
  if (!fila) return null;
  const etapas = [{ n: fila.n, ac: fila.ac, re: fila.re }, ...fila.mas];
  return etapas.reduce((s, e) => s + e.n, 0) >= hay ? todas : etapas;
}

/** Números al azar que salen siempre iguales con la misma semilla (mulberry32, de T. Ettinger, 2017). */
function azar(semilla: number): () => number {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** `n` piezas distintas de las `hay`, numeradas desde 1 (algoritmo de Floyd, CACM 30(9), 1987). */
export function elegirPiezas(hay: number, n: number, semilla: number): number[] {
  const r = azar(semilla);
  const elegidas = new Set<number>();
  for (let j = hay - n + 1; j <= hay; j++) {
    const k = 1 + Math.floor(r() * j);
    elegidas.add(elegidas.has(k) ? j : k);
  }
  return [...elegidas].sort((a, b) => a - b);
}

/** Las piezas de cada tanda, todas distintas. Con la misma semilla salen siempre las mismas. */
export function repartir(hay: number, etapas: readonly Pick<Etapa, 'n'>[], semilla: number): number[][] {
  let quedan = elegirPiezas(
    hay,
    etapas.reduce((s, e) => s + e.n, 0),
    semilla,
  );
  return etapas.map((e, i) => {
    const suyas = new Set(elegirPiezas(quedan.length, e.n, semilla + i + 1).map((k) => quedan[k - 1]!));
    quedan = quedan.filter((p) => !suyas.has(p));
    return [...suyas].sort((a, b) => a - b);
  });
}

export interface Resumen {
  /** `null`: todavía no se puede decir, porque falta medir o porque hay que mirar más piezas. */
  resultado: Resultado | null;
  faltan: number;
  malas: number;
  dudosas: number;
  /** Está todo medido y no basta: hay que mirar la tanda siguiente. */
  sigue: boolean;
}

/** Qué sale del conjunto, contando piezas malas o fallos. */
export function resumir(
  caracteristicas: readonly Pick<Caracteristica, 'clave' | 'critica'>[],
  piezas: readonly number[],
  { ac, re, cuenta }: Pick<Etapa, 'ac' | 're'> & Pick<Muestreo, 'cuenta'>,
  medidas: readonly Medida[],
): Resumen {
  const criticas = new Set(caracteristicas.filter((c) => c.critica).map((c) => c.clave));
  const con = (r: Resultado) => medidas.filter((m) => m.resultado === r);
  const piezasDe = (r: Resultado) => new Set(con(r).map((m) => m.pieza));
  const conMalas = piezasDe('no_conforme');
  const malas = cuenta === 'fallos' ? con('no_conforme').length : conMalas.size;
  const dudosas =
    cuenta === 'fallos'
      ? con('indeterminado').length
      : [...piezasDe('indeterminado')].filter((p) => !conMalas.has(p)).length;
  const faltan = caracteristicas.length * piezas.length - medidas.length;
  const critica = (r: Resultado) => con(r).some((m) => criticas.has(m.clave));
  const de = (resultado: Resultado | null, sigue = false) => ({ resultado, faltan, malas, dudosas, sigue });
  if (critica('no_conforme') || malas >= re) return de('no_conforme');
  if (faltan > 0) return de(null);
  if (critica('indeterminado')) return de('indeterminado');
  if (malas + dudosas <= ac) return de('conforme');
  // Con las dudosas de por medio, solo se sigue si salgan como salgan habría que seguir.
  return malas > ac && malas + dudosas < re ? de(null, true) : de('indeterminado');
}
