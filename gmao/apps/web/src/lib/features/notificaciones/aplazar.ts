import { fechaLocal, sumarDias } from '#lib/ui/formato.ts';

/** A qué hora vuelve un aviso que se deja para otro día: al empezar la jornada. */
export const HORA = 8;

/** Los ratos más habituales. Devuelve el momento en que vuelve el aviso. */
export const RATOS = {
  horas: { nombre: 'Dentro de 4 horas', hasta: (ahora: Date) => new Date(ahora.getTime() + 4 * 3_600_000) },
  manana: { nombre: 'Mañana por la mañana', hasta: (ahora: Date) => delDia(sumarDias(fechaLocal(ahora), 1)) },
  lunes: {
    nombre: 'El lunes que viene',
    hasta: (ahora: Date) => delDia(sumarDias(fechaLocal(ahora), (8 - ahora.getDay()) % 7 || 7)),
  },
} as const;
export type Rato = keyof typeof RATOS | 'dia';

export const delDia = (dia: string): Date => new Date(`${dia}T${String(HORA).padStart(2, '0')}:00:00`);

/** La campana vuelve a contar cuando cambia algo en la página de los avisos. */
export const CAMBIO = 'gmao:avisos';

export const GRAVEDADES = {
  critica: 'Urgente',
  alta: 'Alta',
  advertencia: 'Normal',
  informativa: 'Para saber',
} as const;
