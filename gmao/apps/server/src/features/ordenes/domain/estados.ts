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

/** Hasta cuándo se puede deshacer un cambio de estado: es para un despiste, no para reescribir el historial. */
export const SEGUNDOS_PARA_DESHACER = 120;

/**
 * Los cambios de estado que se deshacen sin dejar nada a medias («de>a»). Terminar no está, porque lleva el parte de
 * cierre (para eso está «reabrir»), ni cerrar, que mueve el plan preventivo.
 */
const REVERSIBLES: ReadonlySet<string> = new Set([
  'aviso>pendiente',
  'aviso>asignada',
  'aviso>cancelada',
  'pendiente>asignada',
  'pendiente>cancelada',
  'asignada>cancelada',
  'en_espera>cancelada',
  'asignada>en_curso',
  'en_curso>en_espera',
  'en_espera>en_curso',
  'terminada>en_curso',
]);

interface UltimoCambio {
  de: Estado | null;
  a: Estado;
  usuario_id: number | null;
  /** Segundos que han pasado. */
  hace: number;
}

/** El estado al que vuelve la orden al deshacer su último cambio, o lanza 403 (no es suyo) o 409 (ya no se puede). */
export function comprobarDeshacer(estado: Estado, ultimo: UltimoCambio | null, usuarioId: number): Estado {
  if (!ultimo?.de || ultimo.a !== estado || !REVERSIBLES.has(`${ultimo.de}>${ultimo.a}`))
    fail(409, 'Ese cambio ya no se puede deshacer');
  if (ultimo.usuario_id !== usuarioId) fail(403, 'Solo puede deshacerlo quien ha hecho el cambio');
  if (ultimo.hace > SEGUNDOS_PARA_DESHACER) fail(409, 'Ha pasado demasiado tiempo para deshacerlo');
  return ultimo.de;
}
