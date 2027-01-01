import type { Respuesta } from '#lib/api/client.ts';
import { euros, numero } from '#lib/ui/formato.ts';

/** Lo que cuesta cada máquina, y arreglarla o cambiarla. */
export type Coste = Respuesta<'/api/costes/maquinas'>['maquinas'][number];
export type Comparacion = Respuesta<'/api/costes/maquinas/{id}/comparaciones'>[number];

/** De la que más cuesta a la que menos, con qué parte de todo lo gastado llevan entre ella y las anteriores. */
export function acumuladas(l: readonly Coste[]): (Coste & { acumulado: number })[] {
  const orden = l.filter((m) => m.total > 0).sort((a, b) => b.total - a.total);
  const total = orden.reduce((s, m) => s + m.total, 0);
  let suma = 0;
  return orden.map((m) => ({ ...m, acumulado: ((suma += m.total) / total) * 100 }));
}

/** Cuántas hacen falta, de las que más cuestan, para llegar al 80 % de lo gastado. */
export const lasDelOchenta = (l: readonly { acumulado: number }[]): number =>
  l.length ? l.findIndex((m) => m.acumulado >= 80 - 1e-6) + 1 : 0;

export const SALE = {
  seguir: ['bien', 'Sale mejor seguir con ella'],
  cambiar: ['violeta', 'Sale mejor cambiarla'],
  parecido: ['gris', 'Sale parecido'],
} as const;

const DUDAS: Record<Comparacion['resultado']['dudas'][number]['clave'], string> = {
  seguir_anual: 'mantener la vieja',
  seguir_arreglo: 'el arreglo',
  cambiar_precio: 'la nueva',
  cambiar_anual: 'mantener la nueva',
  interes: 'el interés',
};

const EN_FRASE = { seguir: 'saldría mejor seguir', cambiar: 'saldría mejor cambiarla', parecido: 'saldría parecido' };

/** Cuánto hay que fiarse del resultado: qué pasaría si cada número fuera un 20 % menor o mayor. */
export function loQueCambia(r: Comparacion['resultado']): string {
  const frases = r.dudas.flatMap((d) => [
    ...(d.menos === r.sale ? [] : [`con ${DUDAS[d.clave]} un 20 % menos, ${EN_FRASE[d.menos]}`]),
    ...(d.mas === r.sale ? [] : [`con ${DUDAS[d.clave]} un 20 % más, ${EN_FRASE[d.mas]}`]),
  ]);
  if (!frases.length) return 'Con cualquiera de los números un 20 % arriba o abajo sale lo mismo.';
  if (r.sale === 'parecido') return 'Está tan justo que un 20 % arriba o abajo en los números lo decide.';
  return `Ojo: ${frases.join('; ')}.`;
}

/** Los números con los que se hizo, en dos frases. */
export const supuestos = (x: Comparacion): [string, string] => [
  `Arreglarla, ${euros(x.seguir_arreglo)}; darían por ella ${euros(x.seguir_venta)}; mantenerla, ${euros(x.seguir_anual)} al año${x.seguir_sube ? `, subiendo un ${numero(x.seguir_sube, 1)} % cada año` : ''}; aguantaría ${x.seguir_anios === 1 ? '1 año' : `${x.seguir_anios} años`}.`,
  `La nueva, ${euros(x.cambiar_precio)}; mantenerla, ${euros(x.cambiar_anual)} al año; duraría ${x.cambiar_anios === 1 ? '1 año' : `${x.cambiar_anios} años`} y entonces valdría ${euros(x.cambiar_final)}. Interés, ${numero(x.interes, 1)} %.`,
];
