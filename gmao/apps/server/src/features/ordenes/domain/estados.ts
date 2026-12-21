import { fail } from '../../../shared/errors.ts';
import type { Permiso } from '../../usuarios/domain/roles.ts';

/**
 * Ciclo de vida de una orden de trabajo (OT):
 *
 *   aviso ──aprobar──▶ pendiente ──asignar──▶ asignada ──iniciar──▶ en_curso ──terminar──▶ terminada ──cerrar──▶ cerrada
 *     │                    │                     │                  │  ▲                     │
 *     └─rechazar─▶ cancelada ◀────cancelar───────┘          pausar  │  │ reanudar            └─reabrir─▶ en_curso
 *                                                                   ▼  │
 *                                                                 en_espera
 *
 * - Un aviso lo crea cualquiera que pueda avisar (operador, técnico…); el responsable lo aprueba o lo rechaza.
 * - Las preventivas que genera un plan nacen ya en «pendiente».
 * - «terminar» la hace quien ejecuta e incluye el cierre técnico (qué falló y por qué, con la taxonomía).
 * - «cerrar» la hace el responsable: valida el cierre. Así los datos de fallos que alimentan la fiabilidad pasan por
 *   dos personas.
 */

export const ESTADOS = [
  'aviso',
  'pendiente',
  'asignada',
  'en_curso',
  'en_espera',
  'terminada',
  'cerrada',
  'cancelada',
] as const;
export type Estado = (typeof ESTADOS)[number];

export const ACCIONES = [
  'aprobar',
  'rechazar',
  'asignar',
  'iniciar',
  'pausar',
  'reanudar',
  'terminar',
  'cerrar',
  'reabrir',
  'cancelar',
] as const;
export type Accion = (typeof ACCIONES)[number];

interface Transicion {
  desde: readonly Estado[];
  a: Estado;
  permiso: Permiso;
}

export const TRANSICIONES: Record<Accion, Transicion> = {
  aprobar: { desde: ['aviso'], a: 'pendiente', permiso: 'ordenes.planificar' },
  rechazar: { desde: ['aviso'], a: 'cancelada', permiso: 'ordenes.planificar' },
  asignar: { desde: ['pendiente', 'asignada'], a: 'asignada', permiso: 'ordenes.planificar' },
  iniciar: { desde: ['asignada'], a: 'en_curso', permiso: 'ordenes.ejecutar' },
  pausar: { desde: ['en_curso'], a: 'en_espera', permiso: 'ordenes.ejecutar' },
  reanudar: { desde: ['en_espera'], a: 'en_curso', permiso: 'ordenes.ejecutar' },
  terminar: { desde: ['en_curso'], a: 'terminada', permiso: 'ordenes.ejecutar' },
  cerrar: { desde: ['terminada'], a: 'cerrada', permiso: 'ordenes.planificar' },
  reabrir: { desde: ['terminada'], a: 'en_curso', permiso: 'ordenes.planificar' },
  cancelar: { desde: ['pendiente', 'asignada', 'en_espera'], a: 'cancelada', permiso: 'ordenes.planificar' },
};

export const ABIERTAS: readonly Estado[] = ['aviso', 'pendiente', 'asignada', 'en_curso', 'en_espera', 'terminada'];

interface OrdenEstado {
  estado: Estado;
  asignado_id: number | null;
}
/** Quien hace la acción, con sus permisos en la organización (ver features/usuarios/domain/roles.ts). */
interface Quien {
  id: number;
  permisos: readonly Permiso[];
}
const puede = (q: Quien, p: Permiso) => q.permisos.includes(p);

/** Quien ejecuta tiene que ser la persona asignada, salvo que también pueda planificar (responsable, admin). */
const ejecutaOtraPersona = (t: Transicion, o: OrdenEstado, q: Quien) =>
  t.permiso === 'ordenes.ejecutar' && !puede(q, 'ordenes.planificar') && o.asignado_id !== q.id;

/** Devuelve el estado al que pasa la orden, o lanza 403 (no puede) o 409 (no se puede desde ese estado). */
export function comprobarTransicion(o: OrdenEstado, accion: Accion, q: Quien): Estado {
  const t = TRANSICIONES[accion];
  if (!puede(q, t.permiso)) fail(403, 'No tienes permiso para esto');
  if (!t.desde.includes(o.estado)) fail(409, `No se puede ${accion} una orden en estado «${o.estado}»`);
  if (ejecutaOtraPersona(t, o, q)) fail(403, 'Esta orden está asignada a otra persona');
  return t.a;
}

/** Las acciones que la persona puede hacer ahora con la orden: los botones que enseña la pantalla. */
export const accionesPosibles = (o: OrdenEstado, q: Quien): Accion[] =>
  ACCIONES.filter((a) => {
    const t = TRANSICIONES[a];
    return puede(q, t.permiso) && t.desde.includes(o.estado) && !ejecutaOtraPersona(t, o, q);
  });
