import { fail } from '../../../shared/errors.ts';
import { normalizar } from './normalizar.ts';

/**
 * Gobierno de las tablas maestras, sin base de datos: estados y sus pasos, conversión de unidades y posibles
 * duplicados.
 */

// ── Estados ──────────────────────────────────────────────────────────────────────────────────────────────

/**
 * - borrador: se está preparando; no se ofrece.
 * - pendiente: propuesto, espera que otra persona lo valide.
 * - activo: se ofrece en los desplegables.
 * - suspendido: no se ofrece de momento; se puede volver a activar.
 * - obsoleto: ya no se usa (o se ha sustituido por otro); conserva las referencias que tenía.
 * - archivado: fuera de las listas; se conserva por lo que ya lo usa.
 */
export const ESTADOS_MAESTRO = ['borrador', 'pendiente', 'activo', 'suspendido', 'obsoleto', 'archivado'] as const;
export type EstadoMaestro = (typeof ESTADOS_MAESTRO)[number];

export const NOMBRE_ESTADO: Record<EstadoMaestro, string> = {
  borrador: 'borrador',
  pendiente: 'pendiente de validar',
  activo: 'activo',
  suspendido: 'suspendido',
  obsoleto: 'obsoleto',
  archivado: 'archivado',
};

/** A qué estados se puede pasar desde cada uno. Lo archivado no vuelve. */
export const PASOS: Record<EstadoMaestro, readonly EstadoMaestro[]> = {
  borrador: ['pendiente', 'activo', 'archivado'],
  // Validar (activo) o rechazar (de vuelta a borrador, o archivado).
  pendiente: ['activo', 'borrador', 'archivado'],
  activo: ['suspendido', 'obsoleto'],
  suspendido: ['activo', 'obsoleto'],
  obsoleto: ['activo', 'archivado'],
  archivado: [],
};

/** El estado de un código: el de su ficha o, si no tiene, el que dice `activo`. */
export const estadoDe = (ficha: { estado: string } | null | undefined, activo: number | boolean): EstadoMaestro =>
  ficha && (ESTADOS_MAESTRO as readonly string[]).includes(ficha.estado)
    ? (ficha.estado as EstadoMaestro)
    : activo
      ? 'activo'
      : 'suspendido';

/** Solo un código activo se ofrece para usarlo. */
export const activoDe = (e: EstadoMaestro): 0 | 1 => (e === 'activo' ? 1 : 0);

/** Comprueba un paso de estado, explicando cuáles se pueden dar. */
export function comprobarPaso(desde: EstadoMaestro, hasta: EstadoMaestro): void {
  if (desde === hasta) fail(400, `Ya está ${NOMBRE_ESTADO[hasta]}`);
  if (!PASOS[desde].includes(hasta))
    fail(
      409,
      PASOS[desde].length
        ? `De ${NOMBRE_ESTADO[desde]} no se pasa a ${NOMBRE_ESTADO[hasta]}: solo a ${PASOS[desde].map((e) => NOMBRE_ESTADO[e]).join(', ')}`
        : `Un código ${NOMBRE_ESTADO[desde]} ya no cambia de estado`,
    );
}

// ── Unidades ─────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Magnitudes físicas de las unidades, con su unidad base del SI (BIPM, «Le Système international d'unités», 9.ª ed.,
 * 2019). «cantidad» son las que solo cuentan (unidad, juego, caja): no se convierten entre sí.
 */
export const DIMENSIONES = {
  cantidad: { nombre: 'Cantidad', base: null },
  longitud: { nombre: 'Longitud', base: 'm' },
  masa: { nombre: 'Masa', base: 'kg' },
  volumen: { nombre: 'Volumen', base: 'm³' },
  presion: { nombre: 'Presión', base: 'Pa' },
  temperatura: { nombre: 'Temperatura', base: 'K' },
  velocidad: { nombre: 'Velocidad', base: 'm/s' },
  corriente: { nombre: 'Corriente eléctrica', base: 'A' },
  tension: { nombre: 'Tensión eléctrica', base: 'V' },
  resistencia: { nombre: 'Resistencia eléctrica', base: 'Ω' },
  par: { nombre: 'Par', base: 'N·m' },
  giro: { nombre: 'Velocidad de giro', base: 'rpm' },
  proporcion: { nombre: 'Proporción', base: '1' },
} as const;
export type Dimension = keyof typeof DIMENSIONES;
export const esDimension = (v: unknown): v is Dimension => typeof v === 'string' && v in DIMENSIONES;

export interface UnidadConvertible {
  codigo: string;
  simbolo: string;
  dimension: string;
  /** valor en la base = valor × factor + desplazamiento. null: no se convierte. */
  factor: number | null;
  desplazamiento: number;
}

/** Redondea a 12 cifras significativas, para que 0,1 × 3 no dé 0,30000000000000004. */
const redondear = (x: number): number => Number(x.toPrecision(12));

/**
 * Pasa un valor de una unidad a otra de la misma magnitud, por la unidad base: v_base = v × f₁ + d₁ y
 * resultado = (v_base − d₂) / f₂. Entre magnitudes distintas, o con una unidad que no se convierte, es un error.
 */
export function convertir(valor: number, desde: UnidadConvertible, hasta: UnidadConvertible): number {
  if (!Number.isFinite(valor)) fail(400, 'El valor tiene que ser un número');
  if (desde.codigo === hasta.codigo) return valor;
  if (desde.dimension !== hasta.dimension) {
    const n = (d: string) => (esDimension(d) ? DIMENSIONES[d].nombre.toLowerCase() : d);
    fail(
      409,
      `No se convierte «${desde.simbolo}» (${n(desde.dimension)}) en «${hasta.simbolo}» (${n(hasta.dimension)}): son magnitudes distintas`,
    );
  }
  if (desde.factor === null || hasta.factor === null)
    fail(409, `«${desde.simbolo}» y «${hasta.simbolo}» solo cuentan: no hay una equivalencia fija entre ellas`);
  return redondear((valor * desde.factor + desde.desplazamiento - hasta.desplazamiento) / hasta.factor);
}

/** Comprueba cómo se convierte una unidad. Las que cuentan no llevan factor; las demás, uno positivo. */
export function comprobarConversion(
  dimension: unknown,
  factor: unknown,
  desplazamiento: unknown,
): { dimension: Dimension; factor: number | null; desplazamiento: number } {
  if (!esDimension(dimension)) fail(400, 'Esa magnitud no está en la lista');
  if (dimension === 'cantidad') return { dimension, factor: null, desplazamiento: 0 };
  const f = Number(factor);
  if (!Number.isFinite(f) || f <= 0) fail(400, 'El factor a la unidad base es un número mayor que 0');
  const d =
    desplazamiento === undefined || desplazamiento === null || desplazamiento === '' ? 0 : Number(desplazamiento);
  if (!Number.isFinite(d)) fail(400, 'El desplazamiento es un número');
  return { dimension, factor: f, desplazamiento: d };
}

// ── Posibles duplicados ──────────────────────────────────────────────────────────────────────────────────

/** Distancia de edición de Levenshtein (inserciones, borrados y cambios de una letra), con dos filas. */
export function distancia(a: string, b: string): number {
  if (a === b) return 0;
  let previa = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const fila = [i];
    for (let j = 1; j <= b.length; j++)
      fila[j] = Math.min(previa[j]! + 1, fila[j - 1]! + 1, previa[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    previa = fila;
  }
  return previa[b.length]!;
}

/** Las palabras de un nombre, normalizadas y en orden, sin las que no distinguen («de», «la»…). */
const VACIAS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'y', 'e', 'o', 'a', 'en', 'por', 'para', 'con']);
const palabras = (n: string) =>
  normalizar(n)
    .split(' ')
    .filter((p) => p && !VACIAS.has(p))
    .sort()
    .join(' ');

export interface Duplicado<T> {
  a: T;
  b: T;
  motivo: string;
}

/**
 * Parejas de nombres que pueden ser el mismo, para que una persona las revise (nunca se juntan solas):
 * - las mismas palabras en otro orden o con «de», «la»… («Rodamiento de bolas» y «Bolas, rodamiento»);
 * - casi iguales: a una o dos letras de distancia, en nombres de 6 letras o más («Rodamiento» y «Rodamientos»).
 */
export function posiblesDuplicados<T extends { codigo: string; nombre: string }>(filas: readonly T[]): Duplicado<T>[] {
  const out: Duplicado<T>[] = [];
  const claves = filas.map((f) => ({ f, n: normalizar(f.nombre), p: palabras(f.nombre) }));
  for (let i = 0; i < claves.length; i++)
    for (let j = i + 1; j < claves.length; j++) {
      const x = claves[i]!;
      const y = claves[j]!;
      if (x.p && x.p === y.p) out.push({ a: x.f, b: y.f, motivo: 'Las mismas palabras' });
      else if (Math.min(x.n.length, y.n.length) >= 6 && distancia(x.n, y.n) <= 2)
        out.push({ a: x.f, b: y.f, motivo: 'Casi el mismo nombre' });
    }
  return out;
}

/** Un nombre de sistema externo o un código externo: texto corto sin espacios a los lados. */
export function comprobarExterno(sistema: unknown, codigo: unknown): { sistema: string; codigo: string } {
  const s = typeof sistema === 'string' ? sistema.trim() : '';
  const k = typeof codigo === 'string' ? codigo.trim() : '';
  if (!s || s.length > 40) fail(400, 'El sistema es un nombre de hasta 40 letras');
  if (!k || k.length > 60) fail(400, 'El código externo tiene de 1 a 60 caracteres');
  return { sistema: s, codigo: k };
}

/** Un idioma ISO 639-1 (dos letras), que no sea el español de la aplicación. */
export function comprobarIdioma(v: unknown): string {
  if (typeof v !== 'string' || !/^[a-z]{2}$/.test(v)) fail(400, 'El idioma es un código de dos letras (en, fr, ca…)');
  if (v === 'es') fail(400, 'El nombre en español es el propio del código');
  return v;
}
