import type { Respuesta } from '#lib/api/client.ts';

export type Analisis = Respuesta<'/api/almacen/analisis'>;
export type Articulo = Analisis['articulos'][number];

/** Qué conviene mirar de un repuesto, con lo que se lee en su chapa y en el filtro. */
export const AVISOS = {
  parado: { chapa: 'No se usa', filtro: 'Los que no se usan', tono: 'aviso' },
  de_mas: { chapa: 'Hay de más', filtro: 'Los que hay de más', tono: 'aviso' },
  no_llega: { chapa: 'Se va a acabar', filtro: 'Los que se van a acabar', tono: 'alerta' },
  caduca: { chapa: 'Caduca', filtro: 'Los que caducan', tono: 'alerta' },
} as const;

export const DECISIONES = {
  mantener: 'Guardarlo',
  consumir: 'Gastarlo antes de comprar más',
  devolver: 'Devolverlo al proveedor',
  reparar: 'Repararlo',
  baja: 'Darlo de baja',
} as const;

export const TONO_CLASE = { A: 'alerta', B: 'aviso', C: 'gris' } as const;

/** Lo que dura lo que hay, en palabras. */
export function dura(dias: number | null): string {
  if (dias === null) return '—';
  if (dias < 60) return dias === 1 ? '1 día' : `${dias} días`;
  if (dias < 730) return `${Math.round(dias / 30.4)} meses`;
  return dias > 3650 ? 'más de 10 años' : `${Math.round(dias / 365)} años`;
}
