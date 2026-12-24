import { GROSOR_MAX, trazadoBarra } from '../indicadores/grafica.ts';
import { marcasLineales } from '../indicadores/serie.ts';

/**
 * Geometría de los dos gráficos del historial de averías de una máquina, sin DOM: así se prueba sola.
 *
 * - Horas de uso hasta cada avería (TBF), con su media (MTBF, UNE-EN 15341:2019+A1:2022).
 * - Averías acumuladas frente a las horas de uso. Es la forma habitual de ver la tendencia de un equipo reparable:
 *   si falla a un ritmo constante, los puntos siguen una recta; si la curva se empina, falla cada vez más
 *   (NIST/SEMATECH e-Handbook of Statistical Methods, apartado 8.2.2.3).
 */

export interface AveriaUso {
  id: number;
  activo_id: number;
  creada: string;
  titulo: string;
  horas_uso_fallo: number | null;
  tbf_horas: number | null;
}

export const ANCHO = 560;
export const ALTO = 250;
export const MARGEN = { arriba: 12, derecha: 64, abajo: 44, izquierda: 48 };
/** Lo que ocupa el rótulo de un año: por debajo de esta separación se salta para que no se pisen. */
const SEPARACION_ANIOS = 36;

const BASE = ALTO - MARGEN.abajo;
const DERECHA = ANCHO - MARGEN.derecha;

/** Hasta dónde llega un eje que empieza en `min`: la primera marca redonda que cubre `max`. */
function eje(min: number, max: number, cuantas: number) {
  const marcas = marcasLineales(min, max, cuantas);
  const paso = marcas.length > 1 ? marcas[1]! - marcas[0]! : 1;
  if (marcas.at(-1)! < max) marcas.push(Number((marcas.at(-1)! + paso).toPrecision(6)));
  return marcas;
}

/** Las averías son de una sola máquina: solo entonces tiene sentido poner sus horas de uso en un mismo eje. */
export const deUnaMaquina = (filas: readonly AveriaUso[]): boolean => new Set(filas.map((f) => f.activo_id)).size === 1;

const enOrden = (filas: readonly AveriaUso[]) =>
  filas.toSorted((a, b) => a.creada.localeCompare(b.creada) || a.id - b.id);

/** Una columna por avería con TBF, de la más antigua a la más reciente; el año va bajo la primera de cada uno. */
export function columnasTbf(filas: readonly AveriaUso[], mtbf: number | null) {
  const lista = enOrden(filas).filter((f) => f.tbf_horas !== null);
  if (!lista.length) return null;
  const marcas = eje(0, Math.max(1, ...lista.map((f) => f.tbf_horas!)), 5);
  const y = (v: number) => BASE - ((BASE - MARGEN.arriba) * v) / marcas.at(-1)!;
  const franja = (DERECHA - MARGEN.izquierda) / lista.length;
  const grosor = Math.min(GROSOR_MAX, franja * 0.62);
  let anterior = '';
  let ultimoX = -Infinity;
  const columnas = lista.map((f, i) => {
    const x = MARGEN.izquierda + franja * i;
    const cx = x + franja / 2;
    const anio = f.creada.slice(0, 4);
    const rotulo = anio !== anterior && cx - ultimoX >= SEPARACION_ANIOS ? anio : null;
    anterior = anio;
    if (rotulo) ultimoX = cx;
    const alto = BASE - y(f.tbf_horas!);
    return { averia: f, x, franja, cx, rotulo, path: trazadoBarra(cx - grosor / 2, BASE - alto, grosor, alto) };
  });
  return {
    columnas,
    marcas: marcas.map((v) => ({ valor: v, y: y(v) })),
    media: mtbf === null ? null : y(mtbf),
  };
}

/**
 * Escalera de averías acumuladas. Se empieza a contar en la primera de la lista, porque no se sabe cuántas hubo antes
 * de ella, y la recta une la primera con la última: es el ritmo medio entre las dos.
 */
export function acumulado(filas: readonly AveriaUso[]) {
  const lista = filas
    .filter((f) => f.horas_uso_fallo !== null)
    .toSorted((a, b) => a.horas_uso_fallo! - b.horas_uso_fallo! || a.id - b.id);
  const h0 = lista[0]?.horas_uso_fallo ?? 0;
  const h1 = lista.at(-1)?.horas_uso_fallo ?? 0;
  if (lista.length < 2 || h1 <= h0) return null;
  const marcasY = eje(0, lista.length, 5).filter(Number.isInteger);
  const marcasX = marcasLineales(h0, h1, 4);
  const x = (v: number) => MARGEN.izquierda + 8 + ((DERECHA - MARGEN.izquierda - 8) * (v - h0)) / (h1 - h0);
  const y = (n: number) => BASE - ((BASE - MARGEN.arriba) * n) / marcasY.at(-1)!;
  const puntos = lista.map((f, i) => ({ averia: f, n: i + 1, x: x(f.horas_uso_fallo!), y: y(i + 1) }));
  const [primero, ultimo] = [puntos[0]!, puntos.at(-1)!];
  return {
    puntos,
    path: `M${primero.x},${primero.y}${puntos
      .slice(1)
      .map((p) => `H${p.x}V${p.y}`)
      .join('')}`,
    recta: { x1: primero.x, y1: primero.y, x2: ultimo.x, y2: ultimo.y },
    marcasX: marcasX.map((v) => ({ valor: v, x: x(v) })),
    marcasY: marcasY.map((v) => ({ valor: v, y: y(v) })),
  };
}
