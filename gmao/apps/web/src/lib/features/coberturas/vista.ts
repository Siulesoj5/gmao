import type { Respuesta } from '#lib/api/client.ts';

export type Cobertura = Respuesta<'/api/coberturas'>[number];

export const CLASES = { contrato: 'Contrato', garantia: 'Garantía' } as const;

export const SITUACIONES: Record<Cobertura['situacion'], { nombre: string; tono: string }> = {
  borrador: { nombre: 'Borrador', tono: 'gris' },
  sin_empezar: { nombre: 'Aún no empieza', tono: 'gris' },
  vigente: { nombre: 'En vigor', tono: 'bien' },
  por_vencer: { nombre: 'Se acaba pronto', tono: 'aviso' },
  agotada: { nombre: 'Sin intervenciones', tono: 'alerta' },
  suspendida: { nombre: 'Suspendido', tono: 'aviso' },
  vencida: { nombre: 'Caducado', tono: 'alerta' },
  terminada: { nombre: 'Terminado', tono: 'gris' },
};

export const CADA_CUOTA = { mes: 'al mes', trimestre: 'al trimestre', anio: 'al año', unica: 'una vez' } as const;

/** Lo que cubre, en una línea: «mano de obra y desplazamiento». */
export function queCubre(c: { mano_obra: number; repuestos: number; desplazamiento: number }): string {
  const cosas = [
    c.mano_obra && 'mano de obra',
    c.repuestos && 'repuestos',
    c.desplazamiento && 'desplazamiento',
  ].filter((x) => typeof x === 'string');
  return cosas.length ? new Intl.ListFormat('es').format(cosas) : 'nada marcado';
}
