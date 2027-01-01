import type { EntradaMenu } from '#lib/ui/menu.svelte.ts';
import type { Permiso } from '#lib/features/sesion/sesion.svelte.ts';
import { type Accion, esPropuesta, MOTIVOS_ESPERA, type MotivoEspera, type Orden, PRIORIDADES } from './etiquetas.ts';

/**
 * El clic derecho sobre una orden (fila de la lista, tarjeta del Kanban o del calendario y las del inicio).
 *
 * Los cambios de estado salen solo si la persona los puede hacer desde el estado en que está la orden (las mismas
 * reglas que el servidor, ver apps/server/src/features/ordenes/domain/estados.ts). Los que piden algo más (el cierre
 * técnico al terminar, la seguridad al empezar) o son más delicados (cancelar, rechazar, validar el cierre) abren
 * la orden para hacerlos allí, con su confirmación; el resto se hace desde el menú.
 */

type Transicion = { desde: readonly Orden['estado'][]; permiso: Permiso };
const TRANSICIONES: Record<Accion, Transicion> = {
  aprobar: { desde: ['aviso'], permiso: 'ordenes.planificar' },
  rechazar: { desde: ['aviso'], permiso: 'ordenes.planificar' },
  asignar: { desde: ['pendiente', 'asignada'], permiso: 'ordenes.planificar' },
  iniciar: { desde: ['asignada'], permiso: 'ordenes.ejecutar' },
  pausar: { desde: ['en_curso'], permiso: 'ordenes.ejecutar' },
  reanudar: { desde: ['en_espera'], permiso: 'ordenes.ejecutar' },
  terminar: { desde: ['en_curso'], permiso: 'ordenes.ejecutar' },
  cerrar: { desde: ['terminada'], permiso: 'ordenes.planificar' },
  reabrir: { desde: ['terminada'], permiso: 'ordenes.planificar' },
  cancelar: { desde: ['pendiente', 'asignada', 'en_espera'], permiso: 'ordenes.planificar' },
};

export type OrdenMenu = Pick<
  Orden,
  'id' | 'titulo' | 'estado' | 'prioridad' | 'asignado_id' | 'activo_id' | 'descripcion' | 'tipo' | 'especialidad'
>;

export interface Quien {
  yo?: number;
  puede: (p: Permiso) => boolean;
}

/** Las acciones de estado que la persona puede hacer ahora (como `accionesPosibles` del servidor). */
export function accionesPosibles(o: Pick<Orden, 'estado' | 'asignado_id'>, q: Quien): Accion[] {
  return (Object.keys(TRANSICIONES) as Accion[]).filter((a) => {
    const t = TRANSICIONES[a];
    const otraPersona = t.permiso === 'ordenes.ejecutar' && !q.puede('ordenes.planificar') && o.asignado_id !== q.yo;
    return q.puede(t.permiso) && t.desde.includes(o.estado) && !otraPersona;
  });
}

/** Las que se hacen desde el menú; las demás abren la orden. */
const DIRECTAS: Partial<Record<Accion, string>> = {
  aprobar: 'Aprobar',
  iniciar: 'Empezar',
  reanudar: 'Seguir',
};
const EN_LA_ORDEN: Partial<Record<Accion, string>> = {
  terminar: 'Terminar y cerrar el parte…',
  cerrar: 'Validar y cerrar…',
  reabrir: 'Devolver al técnico…',
  rechazar: 'Rechazar el aviso…',
  cancelar: 'Cancelar la orden…',
};

export interface AccionesOrden {
  abrir: (id: number) => void;
  abrirAparte: (id: number) => void;
  copiar: (texto: string, hecho: string) => void;
  accion: (o: OrdenMenu, accion: Accion, extra?: { asignado_id?: number; motivo_espera?: MotivoEspera }) => void;
  prioridad: (o: OrdenMenu, prioridad: number) => void;
  duplicar: (o: OrdenMenu) => void;
}

export function menuOrden(
  o: OrdenMenu,
  q: Quien,
  personas: readonly { id: number; nombre: string }[],
  a: AccionesOrden,
): EntradaMenu[] {
  const posibles = accionesPosibles(o, q);
  // El servidor solo deja planificar las aprobadas y sin terminar.
  const planificable = ['pendiente', 'asignada', 'en_curso', 'en_espera'].includes(o.estado);
  const planifica = q.puede('ordenes.planificar');
  const estado: EntradaMenu[] = [
    ...posibles.filter((x) => DIRECTAS[x]).map((x) => ({ texto: DIRECTAS[x]!, hacer: () => a.accion(o, x) })),
    posibles.includes('pausar') && {
      texto: 'Poner en espera',
      // «Otro» hay que explicarlo: se hace en la orden.
      opciones: (Object.keys(MOTIVOS_ESPERA) as MotivoEspera[]).map((m) => ({
        texto: m === 'otro' ? 'Otro motivo…' : MOTIVOS_ESPERA[m],
        hacer: () => (m === 'otro' ? a.abrir(o.id) : a.accion(o, 'pausar', { motivo_espera: m })),
      })),
    },
    ...posibles
      .filter((x) => EN_LA_ORDEN[x])
      .map((x) => ({
        texto: x === 'rechazar' && esPropuesta(o) ? 'No hacerla ahora…' : EN_LA_ORDEN[x]!,
        peligro: x === 'cancelar' || x === 'rechazar',
        hacer: () => a.abrir(o.id),
      })),
  ];
  return [
    { titulo: `Orden ${o.id}` },
    { texto: 'Abrir', icono: 'arrow-right', hacer: () => a.abrir(o.id) },
    { texto: 'Abrir en una pestaña nueva', icono: 'external-link', hacer: () => a.abrirAparte(o.id) },
    'raya',
    posibles.some((x) => x !== 'asignar') && { texto: 'Cambiar el estado', icono: 'refresh-cw', opciones: estado },
    posibles.includes('asignar') &&
      personas.length > 0 && {
        texto: 'Asignar a',
        icono: 'user',
        opciones: personas.map((p) => ({
          texto: p.nombre,
          marcada: p.id === o.asignado_id,
          hacer: () => a.accion(o, 'asignar', { asignado_id: p.id }),
        })),
      },
    planifica &&
      planificable && {
        texto: 'Prioridad',
        icono: 'arrow-up-down',
        opciones: Object.entries(PRIORIDADES).map(([n, texto]) => ({
          texto,
          marcada: Number(n) === o.prioridad,
          hacer: () => a.prioridad(o, Number(n)),
        })),
      },
    'raya',
    q.puede('ordenes.avisar') && { texto: 'Duplicar', icono: 'copy', hacer: () => a.duplicar(o) },
    { texto: 'Copiar el número', icono: 'hash', hacer: () => a.copiar(String(o.id), 'Número copiado') },
  ];
}
