import type { Esquema } from '#lib/api/client.ts';

/** Nombres para la pantalla de los estados, acciones, tipos y prioridades de las órdenes de trabajo. */

export type Orden = Esquema<'Orden'>;
export type Estado = Orden['estado'];
export type Accion =
  | 'aprobar'
  | 'rechazar'
  | 'asignar'
  | 'iniciar'
  | 'pausar'
  | 'reanudar'
  | 'terminar'
  | 'cerrar'
  | 'reabrir'
  | 'cancelar';

export const ESTADOS: Record<Estado, string> = {
  aviso: 'Aviso',
  pendiente: 'Pendiente',
  asignada: 'Asignada',
  en_curso: 'En curso',
  en_espera: 'En espera',
  terminada: 'Terminada',
  cerrada: 'Cerrada',
  cancelada: 'Cancelada',
};

/** El texto del botón de cada acción. */
export const ACCIONES: Record<Accion, string> = {
  aprobar: 'Aprobar',
  rechazar: 'Rechazar',
  asignar: 'Asignar',
  iniciar: 'Empezar',
  pausar: 'Poner en espera',
  reanudar: 'Seguir',
  terminar: 'Terminar y cerrar el parte',
  cerrar: 'Validar y cerrar',
  reabrir: 'Devolver al técnico',
  cancelar: 'Cancelar',
};

/** La acción que hace avanzar la orden: es el botón que se destaca. */
const AVANCE: readonly Accion[] = ['aprobar', 'asignar', 'iniciar', 'terminar', 'cerrar', 'reanudar'];
export const accionPrincipal = (acciones: readonly Accion[]): Accion | undefined =>
  AVANCE.find((a) => acciones.includes(a));

export const TIPOS: Record<Orden['tipo'], string> = {
  correctiva: 'Correctiva (avería)',
  preventiva: 'Preventiva',
  mejora: 'Mejora',
};

export const PRIORIDADES: Record<number, string> = {
  1: 'Urgente: máquina parada',
  2: 'Alta',
  3: 'Normal',
  4: 'Baja',
};

/** Clase de la chapa según el estado: lo que espera a alguien resalta; lo cerrado, en verde. */
export const tonoEstado = (e: Estado): string =>
  e === 'aviso' || e === 'en_espera' ? 'alerta' : e === 'cerrada' ? 'bien' : '';

/** Fecha y hora del servidor («2027-03-08 10:15:00», en UTC) en hora local, corta. */
export function fechaCorta(s: string | null): string {
  if (!s) return '—';
  const d = new Date(`${s.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime())
    ? s
    : d.toLocaleString('es-ES', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
}
