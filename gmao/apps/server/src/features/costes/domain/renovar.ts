/**
 * ¿Arreglar una máquina o cambiarla? Se compara el coste anual equivalente de cada opción (Blank y Tarquin, «Engineering
 * Economy», 8.ª ed., McGraw-Hill, 2018, cap. 6, «Annual Worth Analysis», y cap. 11, «Replacement and Retention
 * Decisions»): todo lo que cuesta, puesto en euros de hoy y repartido en una cantidad igual cada año. Así se comparan
 * opciones que duran distinto. La UNE-EN 60300-3-3 (coste del ciclo de vida) pide decir con qué números se hace.
 *
 * - Todo va en euros de hoy, sin inflación; por eso el interés es el real (el del dinero menos la inflación).
 * - Lo que darían hoy por la máquina vieja cuenta como coste de quedársela: es dinero al que se renuncia.
 */

export interface Supuestos {
  /** % al año, sin contar la inflación. */
  interes: number;
  seguir_arreglo: number;
  seguir_venta: number;
  seguir_anual: number;
  /** % que sube cada año lo que cuesta mantenerla, porque envejece. */
  seguir_sube: number;
  seguir_anios: number;
  /** Con transporte y puesta en marcha. */
  cambiar_precio: number;
  cambiar_anual: number;
  cambiar_anios: number;
  cambiar_final: number;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** El coste anual equivalente de gastar algo hoy, algo cada año (que puede ir subiendo) y recuperar algo al final. */
export function costeAnual(x: {
  hoy: number;
  anual: number;
  sube?: number;
  final?: number;
  anios: number;
  interes: number;
}): number {
  const i = x.interes / 100;
  const g = (x.sube ?? 0) / 100;
  let valor = x.hoy - (x.final ?? 0) / (1 + i) ** x.anios;
  for (let k = 1; k <= x.anios; k++) valor += (x.anual * (1 + g) ** (k - 1)) / (1 + i) ** k;
  return i === 0 ? valor / x.anios : (valor * i) / (1 - (1 + i) ** -x.anios);
}

const seguir = (s: Supuestos, anual = s.seguir_anual) =>
  costeAnual({
    ...{ hoy: s.seguir_arreglo + s.seguir_venta, anual, sube: s.seguir_sube },
    ...{ anios: s.seguir_anios, interes: s.interes },
  });
const cambiar = (s: Supuestos) =>
  costeAnual({
    ...{ hoy: s.cambiar_precio, anual: s.cambiar_anual, final: s.cambiar_final },
    ...{ anios: s.cambiar_anios, interes: s.interes },
  });

export type Sale = 'seguir' | 'cambiar' | 'parecido';

/** Con menos de un 5 % de diferencia no se puede decir que una salga mejor: los números son supuestos. */
const IGUAL = 0.05;
const mejor = (a: number, b: number): Sale =>
  Math.abs(a - b) <= IGUAL * Math.min(Math.abs(a), Math.abs(b)) ? 'parecido' : a < b ? 'seguir' : 'cambiar';

/** Lo que más se suele equivocar al suponer, y cuánto se mueve para ver si cambia el resultado. */
const DUDAS = ['seguir_anual', 'seguir_arreglo', 'cambiar_precio', 'cambiar_anual', 'interes'] as const;
const MUEVE = 20;

export function comparar(s: Supuestos) {
  const [a, b] = [seguir(s), cambiar(s)];
  const con = (clave: (typeof DUDAS)[number], pct: number) => {
    const t = { ...s, [clave]: s[clave] * (1 + pct / 100) };
    return mejor(seguir(t), cambiar(t));
  };
  // El coste anual sube en línea recta con lo que cuesta mantenerla: el punto en que dan igual sale de una división.
  const empate = s.seguir_anual + (b - a) / (seguir(s, 1) - seguir(s, 0));
  return {
    seguir: r2(a),
    cambiar: r2(b),
    sale: mejor(a, b),
    /** Con cuánto al año de mantenimiento daría igual; null si aunque no costara nada saldría mejor cambiarla. */
    empate: empate >= 0 ? r2(empate) : null,
    dudas: DUDAS.filter((k) => s[k] > 0).map((clave) => ({ clave, menos: con(clave, -MUEVE), mas: con(clave, MUEVE) })),
  };
}
