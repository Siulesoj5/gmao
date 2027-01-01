import type { Respuesta } from '#lib/api/client.ts';

export type Costes = Respuesta<'/api/planes/costes'>;
type Falta = Costes['planes'][number]['cada_vez']['falta'][number];

export const FALTAS: Record<Falta, string> = {
  horas: 'cuánto se tarda',
  tarifa: 'lo que cuesta la hora',
  precio: 'el precio de algún repuesto',
  servicio: 'lo que cobra el proveedor',
};
export const faltaTexto = (falta: readonly Falta[]): string => falta.map((f) => FALTAS[f]).join(' y ');

/** «+25 %», «−10 %», «igual». */
export const conSigno = (n: number): string =>
  n === 0 ? 'igual' : `${n > 0 ? '+' : '−'}${new Intl.NumberFormat('es-ES').format(Math.abs(n))} %`;
