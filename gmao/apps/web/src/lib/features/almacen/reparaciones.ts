import type { Respuesta } from '#lib/api/client.ts';

export type Reparacion = Respuesta<'/api/almacen/reparaciones'>[number];

export const ESTADOS: Record<Reparacion['estado'], { nombre: string; tono: string }> = {
  por_reparar: { nombre: 'Por arreglar', tono: 'aviso' },
  reparando: { nombre: 'Arreglándose', tono: '' },
  por_comprobar: { nombre: 'Arreglada, por comprobar', tono: 'violeta' },
  apta: { nombre: 'Vuelve a servir', tono: 'bien' },
  baja: { nombre: 'Se ha tirado', tono: 'gris' },
};
export const PASOS: Record<Reparacion['pasos'][number]['paso'], string> = {
  apuntada: 'Apuntada',
  enviada: 'A arreglar',
  arreglada: 'Arreglada',
  comprobada: 'Comprobada',
  otra_vez: 'No ha quedado bien, otra vez a arreglar',
  baja: 'Se tira',
};
export const terminada = (r: Reparacion): boolean => r.estado === 'apta' || r.estado === 'baja';
/** Arreglarla ya cuesta tanto o más que una nueva. Sin precio en el catálogo no se sabe. */
export const noCompensa = (r: Reparacion): boolean =>
  r.precio_nueva > 0 && !terminada(r) && r.coste >= r.precio_nueva * r.cantidad;
