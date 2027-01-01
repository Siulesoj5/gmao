import type { Respuesta } from '#lib/api/client.ts';

export type Candidato = Respuesta<'/api/alcance/maquina/{id}'>[number];

export const TRATOS = {
  preferente: { nombre: 'Preferente', tono: 'bien' },
  alternativo: { nombre: 'Alternativo', tono: '' },
  excluido: { nombre: 'No puede', tono: 'alerta' },
} as const;

/** Lo que se sabe de un proveedor para esa máquina, en una línea. */
export const queHay = (x: Candidato): string =>
  [
    x.contrato && 'tiene contrato',
    x.garantia && 'la tiene en garantía',
    x.trabajos && (x.trabajos === 1 ? 'ya ha trabajado en ella' : `ha trabajado en ella ${x.trabajos} veces`),
    x.especialidad && `solo para ${x.especialidad}`,
    x.nota,
  ]
    .filter(Boolean)
    .join(', ');
