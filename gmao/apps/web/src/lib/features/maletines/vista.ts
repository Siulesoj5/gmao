import type { Respuesta } from '#lib/api/client.ts';
import { fecha } from '#lib/ui/formato.ts';

/** Maletines de herramientas, aparatos y material. */
export type Maletin = Respuesta<'/api/maletines'>[number];
export type Ficha = Respuesta<'/api/maletines/{id}'>;

/** Cómo está un maletín, lo más urgente primero. */
export function estadoDe(m: Pick<Maletin, 'falta' | 'toca'>, hoy: string) {
  return [
    ...(m.falta ? [{ texto: `Falta: ${m.falta}`, tono: 'alerta' }] : []),
    ...(m.toca <= hoy ? [{ texto: `Toca contarlo desde el ${fecha(m.toca)}`, tono: 'aviso' }] : []),
    ...(!m.falta && m.toca > hoy ? [{ texto: 'Completo', tono: 'bien' }] : []),
  ];
}
