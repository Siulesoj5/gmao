import type { Respuesta } from '#lib/api/client.ts';
import { eurosRedondos, numero } from '#lib/ui/formato.ts';

export type SaleMal = Respuesta<'/api/costes/sale-mal'>;

export const PARTES: { clave: keyof SaleMal['partes']; nombre: string; cuando: string }[] = [
  { clave: 'arreglar', nombre: 'Arreglar no conformidades', cuando: 'Las órdenes que se hicieron para eso' },
  { clave: 'gastos', nombre: 'Otros gastos que trajeron', cuando: 'Facturas, portes, material' },
  { clave: 'repetidas', nombre: 'Volver a arreglar lo mismo', cuando: 'Averías que vuelven en menos de 90 días' },
  { clave: 'material', nombre: 'Material que llegó mal', cuando: 'Solo el que se tiró' },
];

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export const nombreMes = (mes: string): string => `${MESES[Number(mes.slice(5, 7)) - 1]!} ${mes.slice(0, 4)}`;

/** Lo que sigue a la cifra: si es mucho o poco, y lo que ha vuelto. */
export function enPalabras(d: SaleMal): string {
  if (!d.total) return 'Nada de lo apuntado en este tiempo.';
  const gasto = d.averias + d.resto;
  // Solo lo de las órdenes, que es lo que se puede comparar con todas las órdenes.
  const deOrdenes = d.partes.arreglar + d.partes.repetidas;
  const deCada =
    gasto > 0 && deOrdenes
      ? `De cada 100 € gastados en órdenes, ${numero((100 * deOrdenes) / gasto, 1)} han sido por esto. `
      : '';
  return [
    deCada,
    d.recuperado ? `Han vuelto ${eurosRedondos(d.recuperado)}. ` : '',
    d.de_clientes ? `${eurosRedondos(d.de_clientes)} son de cosas que vio un cliente.` : '',
  ]
    .join('')
    .trim();
}
