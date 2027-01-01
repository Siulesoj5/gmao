import type { Respuesta } from '#lib/api/client.ts';
import { numero } from '#lib/ui/formato.ts';
import type { Solicitud } from './solicitudes.ts';

export type OfertaMaterial = Respuesta<'/api/almacen/solicitudes/{id}/ofertas'>['ofertas'][number];

export const ESTADOS: Record<OfertaMaterial['estado'], { nombre: string; tono: string }> = {
  pedida: { nombre: 'Sin contestar', tono: 'aviso' },
  recibida: { nombre: 'Ha contestado', tono: 'bien' },
  sustituida: { nombre: 'La cambió', tono: 'gris' },
  no_recibida: { nombre: 'No contestó', tono: 'gris' },
};

export const ORDENES = {
  precio: 'Las más baratas primero',
  plazo: 'Las que llegan antes primero',
  garantia: 'Las de más garantía primero',
  valoracion: 'Los mejor valorados primero',
} as const;
export type Orden = keyof typeof ORDENES;

/** Ordena por lo que importa. Lo que no lo dice, las caducadas y las que no han contestado van al final. */
export function ordenar(ofertas: readonly OfertaMaterial[], por: Orden): OfertaMaterial[] {
  const clave = (o: OfertaMaterial): number =>
    ({
      // Una que deja cosas sin ofrecer siempre parece más barata de lo que es: detrás de las completas.
      precio: (o.total ?? Infinity) + (o.faltan ? 1e9 : 0),
      plazo: o.plazo_dias ?? Infinity,
      garantia: o.garantia_meses === null ? Infinity : -o.garantia_meses,
      valoracion: o.valoracion === null ? Infinity : -o.valoracion,
    })[por];
  const grupo = (o: OfertaMaterial) => (o.estado !== 'recibida' ? (o.estado === 'pedida' ? 2 : 3) : o.caducada ? 1 : 0);
  return [...ofertas].sort((a, b) => {
    const [x, y] = [clave(a), clave(b)];
    return grupo(a) - grupo(b) || (x === y ? a.id - b.id : x < y ? -1 : 1);
  });
}

/** Reparte lo que queda por pedir empezando por la más barata de cada cosa. */
export function propuesta(s: Solicitud, ofertas: readonly OfertaMaterial[]): Record<number, number> {
  const vivas = ofertas.filter((o) => o.estado === 'recibida' && !o.caducada).flatMap((o) => o.lineas);
  const r: Record<number, number> = {};
  for (const l of s.lineas) {
    let queda = l.por_pedir;
    for (const x of vivas.filter((y) => y.linea_id === l.id).sort((a, b) => a.precio - b.precio)) {
      const n = Math.round(Math.min(queda, x.cantidad) * 1e4) / 1e4;
      r[x.id] = n;
      queda -= n;
    }
  }
  return r;
}

/** El mensaje para mandar a los proveedores. No lleva precios ni para qué es. */
export const mensaje = (s: Solicitud, limite: string): string =>
  [
    'Hola:',
    '',
    'Necesitamos precio sin IVA, portes, plazo de entrega y garantía de lo siguiente:',
    '',
    ...s.lineas
      .filter((l) => l.por_pedir > 0)
      .map((l) => `- ${numero(l.por_pedir)} ${l.unidad} de ${l.descripcion}${l.codigo ? ` (${l.codigo})` : ''}`),
    '',
    ...(limite ? [`Podéis contestar hasta el ${limite}.`, ''] : []),
    'Gracias.',
  ].join('\n');
