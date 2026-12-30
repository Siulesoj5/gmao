import { sumarMeses } from '../../instrumentos/domain/aptitud.ts';

/** Lo que una persona tiene que tener y lo que le falta. */

export interface Pide {
  /** Un EPI de la lista, valga la talla que valga, o un artículo concreto. */
  epi: string | null;
  repuesto_id: number | null;
  nombre: string;
  cantidad: number;
}

export interface Tiene {
  epi: string | null;
  repuesto_id: number | null;
  quedan: number;
  cambiar: string | null;
  respuesta: 'recibido' | 'no_conforme' | null;
}

const clave = (x: { epi: string | null; repuesto_id: number | null }) => x.epi ?? `#${x.repuesto_id}`;

/**
 * Lo que pide su dotación, con lo que tiene en condiciones: lo que hay que cambiar ya y lo que ha dicho que no está bien
 * no cuentan. Si dos dotaciones piden lo mismo, cuenta la que pide más: el casco es el mismo.
 */
export function dotacionDe(pide: readonly Pide[], tiene: readonly Tiene[], hoy: string) {
  const total = new Map<string, Pide>();
  for (const p of pide) {
    const ya = total.get(clave(p));
    if (!ya || ya.cantidad < p.cantidad) total.set(clave(p), p);
  }
  return [...total.values()].map((p) => {
    const vale = tiene
      .filter(
        (t) =>
          (p.epi !== null ? t.epi === p.epi : t.repuesto_id === p.repuesto_id) &&
          (t.cambiar === null || t.cambiar >= hoy) &&
          t.respuesta !== 'no_conforme',
      )
      .reduce((s, t) => s + t.quedan, 0);
    return {
      nombre: p.nombre,
      cantidad: p.cantidad,
      tiene: Math.round(vale * 1000) / 1000,
      falta: Math.max(0, Math.round((p.cantidad - vale) * 1000) / 1000),
    };
  });
}

/** Hasta cuándo vale lo que se entrega hoy: lo que diga el fabricante o la caducidad del lote, lo que llegue antes. */
export function cuandoCambiar(fecha: string, vidaMeses: number | null, caduca: string | null): string | null {
  const vida = vidaMeses === null ? null : sumarMeses(fecha, vidaMeses);
  if (vida === null || caduca === null) return vida ?? caduca;
  return vida < caduca ? vida : caduca;
}
