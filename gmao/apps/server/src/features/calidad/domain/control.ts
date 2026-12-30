/**
 * Controles de calidad, sin base de datos: qué piezas se miran, si cada medida vale y qué sale del conjunto.
 *
 * - Los límites y la incertidumbre siguen JCGM 106:2012, apartado 8: aceptación simple (8.2) o con banda de guarda
 *   igual a la incertidumbre expandida U (8.3), en la que solo se da por bueno lo que lo es con seguridad.
 * - El muestreo es el simple por atributos de la ISO 2859-1: se miran n piezas y se acepta si las malas no pasan de Ac.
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
export interface Muestreo {
  modo: 'todo' | 'fija' | 'tabla';
  filas: { hasta: number | null; n: number; ac: number }[];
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

/** Cuántas se miran y cuántas malas se admiten. `null`: la tabla no llega a esa cantidad. */
export function tamanoMuestra(m: Muestreo, cantidad: number): { n: number; ac: number } | null {
  const hay = Math.ceil(cantidad);
  if (m.modo === 'todo') return { n: hay, ac: 0 };
  const fila = m.filas.find((f) => f.hasta === null || cantidad <= f.hasta);
  if (!fila) return null;
  // Si se acaban mirando todas porque hay menos que n, no se admite ninguna mala: ya se sabe cuáles son.
  return fila.n >= hay ? { n: hay, ac: 0 } : { n: fila.n, ac: fila.ac };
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

export interface Resumen {
  /** `null`: falta medir y todavía no se puede decir. */
  resultado: Resultado | null;
  faltan: number;
  malas: number;
  dudosas: number;
}

/** Qué sale del conjunto. Se cuentan piezas malas, no defectos: una pieza con dos fallos es una. */
export function resumir(
  caracteristicas: readonly Pick<Caracteristica, 'clave' | 'critica'>[],
  piezas: readonly number[],
  admite: number,
  medidas: readonly Medida[],
): Resumen {
  const criticas = new Set(caracteristicas.filter((c) => c.critica).map((c) => c.clave));
  const con = (r: Resultado) => new Set(medidas.filter((m) => m.resultado === r).map((m) => m.pieza));
  const malas = con('no_conforme');
  const dudosas = [...con('indeterminado')].filter((p) => !malas.has(p)).length;
  const faltan = caracteristicas.length * piezas.length - medidas.length;
  const criticaMal = medidas.some((m) => m.resultado === 'no_conforme' && criticas.has(m.clave));
  const criticaDudosa = medidas.some((m) => m.resultado === 'indeterminado' && criticas.has(m.clave));
  const resultado: Resultado | null =
    criticaMal || malas.size > admite
      ? 'no_conforme'
      : faltan > 0
        ? null
        : criticaDudosa || malas.size + dudosas > admite
          ? 'indeterminado'
          : 'conforme';
  return { resultado, faltan, malas: malas.size, dudosas };
}
