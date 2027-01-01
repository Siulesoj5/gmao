import type { Permiso } from '../../usuarios/domain/roles.ts';

/** Lo que una no conformidad puede pedir a otros y quién lo contesta: quien lleva esa parte del programa. */
export const PETICIONES = {
  parar: { que: 'parar la máquina', permiso: 'activos.editar', urgente: true },
  apartar: { que: 'apartar el material', permiso: 'almacen.gestionar', urgente: true },
  orden: { que: 'hacer una orden de trabajo', permiso: 'ordenes.planificar', urgente: false },
  procedimiento: { que: 'revisar un procedimiento', permiso: 'documentos.editar', urgente: false },
  formacion: { que: 'dar una formación', permiso: 'ordenes.planificar', urgente: false },
  compra: { que: 'comprar algo', permiso: 'almacen.gestionar', urgente: false },
  plan: { que: 'revisar un plan de mantenimiento', permiso: 'preventivo.gestionar', urgente: false },
} as const satisfies Record<string, { que: string; permiso: Permiso; urgente: boolean }>;
export type Clase = keyof typeof PETICIONES;
export const CLASES = Object.keys(PETICIONES) as Clase[];
/** Las que necesitan una máquina. */
export const DE_MAQUINA: readonly Clase[] = ['parar', 'orden'];
