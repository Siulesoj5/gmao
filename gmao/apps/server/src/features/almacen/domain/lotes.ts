import { fail } from '../../../shared/errors.ts';
import { isoDate, optionalNumber, optionalText, text } from '../../../shared/http.ts';

/** Repuestos de los que hay que saber el lote o el número de serie de cada pieza. */

export const CONTROLES = ['no', 'lote', 'serie'] as const;
export type Control = (typeof CONTROLES)[number];

/** Cuánto entra de cada lote. Con número de serie, cada uno es una pieza. */
export interface EntradaLote {
  codigo: string;
  cantidad: number;
  caduca: string | null;
  certificado: string;
}

const redondo = (n: number) => Math.round(n * 10_000) / 10_000;

/** Comprueba los lotes de una entrada: tienen que sumar lo que entra. */
export function leerLotes(v: unknown, control: Control, cantidad: number, que: string): EntradaLote[] {
  const lista = (Array.isArray(v) ? v : []) as Record<string, unknown>[];
  if (control === 'no') {
    if (lista.length) fail(400, `${que} no se lleva por lotes`);
    return [];
  }
  const palabra = control === 'serie' ? 'número de serie' : 'lote';
  if (!lista.length) fail(400, `Falta el ${palabra} de ${que}`);
  if (lista.length > 500) fail(400, 'Como mucho 500 de una vez');
  const lotes = lista.map((l) => ({
    codigo: text(l.codigo, `el ${palabra} de ${que}`, 80),
    cantidad: control === 'serie' ? 1 : (optionalNumber(l.cantidad, 'Cantidad del lote', 0.001, 1_000_000) ?? cantidad),
    caduca: l.caduca ? isoDate(l.caduca) : null,
    certificado: optionalText(l.certificado, 120),
  }));
  if (new Set(lotes.map((l) => l.codigo.toLowerCase())).size !== lotes.length)
    fail(400, `Hay un ${palabra} de ${que} repetido`);
  const suman = redondo(lotes.reduce((s, l) => s + l.cantidad, 0));
  if (suman !== redondo(cantidad))
    fail(
      400,
      control === 'serie'
        ? `Entran ${cantidad} de ${que} y hay ${suman} números de serie`
        : `Los lotes de ${que} suman ${suman} y entran ${cantidad}`,
    );
  return lotes;
}

/** Por qué no se puede usar un lote, o null si se puede. El día en que caduca todavía vale. */
export const motivoNoUsar = (l: { retirado: string; caduca: string | null }, hoy: string): string | null =>
  l.retirado ? `está retirado: ${l.retirado}` : l.caduca !== null && l.caduca < hoy ? 'está caducado' : null;
