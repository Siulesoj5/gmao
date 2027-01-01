import { sumarDias } from './vencimiento.ts';

/**
 * Mantenimiento basado en la condición y predictivo, sin base de datos.
 *
 * La UNE-EN 13306:2018 divide el mantenimiento preventivo en predeterminado (7.3, por calendario o por uso: los
 * planes de `vencimiento.ts`) y basado en la condición (7.4, «que incluye la evaluación de las condiciones físicas, el
 * análisis y las posibles acciones de mantenimiento consiguientes»). El predictivo (7.5) es un mantenimiento basado en
 * la condición «llevado a cabo siguiendo una previsión obtenida del análisis repetido o de características conocidas y
 * de la evaluación de los parámetros significativos de la degradación del elemento». Está, por tanto, dentro del
 * preventivo.
 *
 * Aquí cada punto de medida tiene dos límites (alerta y alarma), como recomienda la ISO 17359:2018 (apartado 6.5) para
 * la vigilancia del estado, y:
 * - Si la última medida pasa de la alarma, se genera una orden condicional.
 * - Si no, con 3 medidas o más se ajusta una recta por mínimos cuadrados a las medidas desde el último mantenimiento y
 *   se extrapola hasta la alarma: es el pronóstico por tendencia de un parámetro de degradación de la ISO 13381-1:2015.
 *   Si la fecha prevista cae antes de `antelacion_dias`, se genera una orden predictiva.
 */

export type Sentido = 'sube' | 'baja';
export type Nivel = 'sin_datos' | 'normal' | 'alerta' | 'alarma';

export interface PuntoCondicion {
  sentido: Sentido;
  valor_alerta: number | null;
  valor_alarma: number;
  /** Los límites por el otro lado, si también es malo por ahí (una presión que ni suba ni baje). */
  alerta_contraria?: number | null;
  alarma_contraria?: number | null;
  /** Cuántas medidas seguidas en alarma hacen falta para crear la orden. */
  muestras?: number;
  frecuencia_dias: number;
  antelacion_dias: number;
}

export interface Lectura {
  /** AAAA-MM-DD */
  fecha: string;
  valor: number;
}

/** Recta y = a + b·x, con x en días desde `origen`. */
export interface Recta {
  origen: string;
  a: number;
  b: number;
}

const DIA = 86_400_000;
const dias = (desde: string, hasta: string) =>
  Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / DIA);

/** ¿El valor ha llegado a este límite? (por arriba si empeora al subir, por abajo si empeora al bajar). */
export const pasa = (sentido: Sentido, valor: number, limite: number): boolean =>
  sentido === 'sube' ? valor >= limite : valor <= limite;

const contrario = (s: Sentido): Sentido => (s === 'sube' ? 'baja' : 'sube');

export function nivel(p: PuntoCondicion, valor: number | null): Nivel {
  if (valor === null) return 'sin_datos';
  const contra = contrario(p.sentido);
  const llega = (lado: Sentido, limite: number | null | undefined) =>
    typeof limite === 'number' && pasa(lado, valor, limite);
  if (llega(p.sentido, p.valor_alarma) || llega(contra, p.alarma_contraria)) return 'alarma';
  if (llega(p.sentido, p.valor_alerta) || llega(contra, p.alerta_contraria)) return 'alerta';
  return 'normal';
}

/**
 * Recta de regresión por mínimos cuadrados (y sobre x):
 *   b = Σ(x − x̄)(y − ȳ) / Σ(x − x̄)²,   a = ȳ − b·x̄
 * Hacen falta 3 medidas o más en al menos dos días distintos; si no, null.
 */
export function tendencia(lecturas: readonly Lectura[]): Recta | null {
  if (lecturas.length < 3) return null;
  const orden = [...lecturas].sort((x, y) => x.fecha.localeCompare(y.fecha));
  const origen = orden[0]!.fecha;
  const xs = orden.map((l) => dias(origen, l.fecha));
  const ys = orden.map((l) => l.valor);
  const xm = xs.reduce((s, x) => s + x, 0) / xs.length;
  const ym = ys.reduce((s, y) => s + y, 0) / ys.length;
  const sxx = xs.reduce((s, x) => s + (x - xm) ** 2, 0);
  if (sxx === 0) return null;
  const sxy = xs.reduce((s, x, i) => s + (x - xm) * (ys[i]! - ym), 0);
  const b = sxy / sxx;
  return { origen, a: ym - b * xm, b };
}

/**
 * Fecha en la que la recta llega a la alarma, o null si la tendencia no va hacia ella (estable o mejorando).
 * Se redondea al día siguiente: la previsión no adelanta lo que la recta no ha alcanzado.
 */
export function fechaAlarma(p: PuntoCondicion, r: Recta | null): string | null {
  if (!r || r.b === 0) return null;
  const empeora = p.sentido === 'sube' ? r.b > 0 : r.b < 0;
  const limite = empeora ? p.valor_alarma : (p.alarma_contraria ?? null);
  if (limite === null) return null;
  return sumarDias(r.origen, Math.ceil((limite - r.a) / r.b));
}

export interface EstadoPunto {
  ultima_fecha: string | null;
  ultimo_valor: number | null;
  nivel: Nivel;
  /** Cuánto cambia la medida por día según la tendencia (null si no hay bastantes medidas). */
  pendiente_dia: number | null;
  fecha_alarma_prevista: string | null;
  proxima_medida: string | null;
  toca_medir: boolean;
  /** Cuántas medidas más en alarma faltan para crear la orden. 0 si no está en alarma o ya está confirmada. */
  por_confirmar: number;
}

/** De las últimas medidas, las que van seguidas en alarma, y cuántas faltan para las que pide el punto. */
function porConfirmar(p: PuntoCondicion, orden: readonly Lectura[]): number {
  const buena = orden.findLastIndex((l) => nivel(p, l.valor) !== 'alarma');
  const seguidas = orden.length - 1 - buena;
  return seguidas ? Math.max(0, (p.muestras ?? 1) - seguidas) : 0;
}

/** `lecturas`: las que cuentan, desde el último mantenimiento de ese punto. `hoy` en AAAA-MM-DD. */
export function estadoPunto(p: PuntoCondicion, lecturas: readonly Lectura[], hoy: string): EstadoPunto {
  const orden = [...lecturas].sort((x, y) => x.fecha.localeCompare(y.fecha));
  const ultima = orden.at(-1) ?? null;
  const r = tendencia(orden);
  const proxima = ultima ? sumarDias(ultima.fecha, p.frecuencia_dias) : null;
  return {
    ultima_fecha: ultima?.fecha ?? null,
    ultimo_valor: ultima?.valor ?? null,
    nivel: nivel(p, ultima?.valor ?? null),
    pendiente_dia: r ? Math.round(r.b * 10_000) / 10_000 : null,
    fecha_alarma_prevista: fechaAlarma(p, r),
    proxima_medida: proxima,
    toca_medir: proxima === null || hoy >= proxima,
    por_confirmar: porConfirmar(p, orden),
  };
}

/** Como mucho, estos días de margen después de que toque medir antes de dar un punto por abandonado. */
export const MARGEN_SIN_MEDIR = 30;

/**
 * Desde cuándo no llega ninguna medida de un punto, si ya es demasiado: ha pasado el día en que tocaba y, además, otro
 * periodo entero (30 días como mucho, para los que se miden una vez al año). Null si está al día. `desde` es la última
 * medida que hay, aunque sea de antes del último mantenimiento, o el día en que se creó el punto.
 */
export const sinMedirDesde = (desde: string, frecuencia: number, hoy: string): string | null =>
  hoy > sumarDias(desde, frecuencia + Math.min(frecuencia, MARGEN_SIN_MEDIR)) ? desde : null;

/**
 * Qué orden hay que generar: condicional si ya está en alarma (con las medidas seguidas que pida el punto), predictiva si llegará antes de la antelación.
 */
export function ordenNecesaria(p: PuntoCondicion, e: EstadoPunto, hoy: string): 'condicional' | 'predictivo' | null {
  if (e.nivel === 'alarma') return e.por_confirmar ? null : 'condicional';
  if (e.fecha_alarma_prevista && e.fecha_alarma_prevista <= sumarDias(hoy, p.antelacion_dias)) return 'predictivo';
  return null;
}
