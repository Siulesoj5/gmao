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

/** Algo que queda por hacer al dar por buena una orden. */
export interface Pendiente {
  que: string;
  responsable_id: number;
  limite: string;
}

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

/** Una orden preventiva sin aprobar no es el aviso de nadie: la propone su plan. */
export const esPropuesta = (o: Pick<Orden, 'tipo' | 'estado'>) => o.tipo === 'preventiva' && o.estado === 'aviso';
export const nombreEstado = (o: Pick<Orden, 'tipo' | 'estado'>) => (esPropuesta(o) ? 'Propuesta' : ESTADOS[o.estado]);

/** Lo que dice quien revisa una urgencia ya atendida. */
export const REVISIONES_URGENCIA = {
  bien: 'No podía esperar y se hizo bien',
  mejorar: 'No podía esperar, pero hay algo que mejorar',
  podia_esperar: 'Podía haber esperado a la orden',
} as const;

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
  cancelar: 'Cancelar la orden',
};

export const MOTIVOS_ESPERA = {
  material: 'Falta material',
  produccion: 'La máquina hace falta para producir',
  personal: 'Falta personal',
  proveedor: 'Se espera a un proveedor',
  autorizacion: 'Falta una autorización',
  seguridad: 'No es seguro seguir',
  otro: 'Otro (explícalo en el comentario)',
} as const;
export type MotivoEspera = keyof typeof MOTIVOS_ESPERA;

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
  1: 'Urgente',
  2: 'Alta',
  3: 'Normal',
  4: 'Baja',
};

export const GRAVEDADES = [
  'Muy grave: peligro para personas o el medio ambiente',
  'Grave: la producción está parada',
  'Media: se trabaja peor',
  'Leve: casi no se nota',
];
export const URGENCIAS = ['Ya', 'Hoy', 'Esta semana', 'Cuando se pueda'];
export const HITOS = { revisar: 'Mirar el aviso', empezar: 'Empezar', resolver: 'Resolver' } as const;

/** ¿Se ha pasado ya ese momento? Los sellos del servidor van en UTC. */
export const pasado = (vence: string | null): boolean =>
  vence !== null && Date.parse(`${vence.replace(' ', 'T')}Z`) < Date.now();

/**
 * Tono de la pastilla de cada estado: el aviso, en ámbar (espera que alguien lo mire); lo parado, en rojo; lo que
 * avanza, en violeta y azul; lo acabado, en verde, y lo que no pasará, en gris.
 */
const TONOS: Record<Estado, string> = {
  aviso: 'aviso',
  pendiente: 'gris',
  asignada: 'violeta',
  en_curso: '',
  en_espera: 'alerta',
  terminada: 'bien',
  cerrada: 'bien',
  cancelada: 'gris',
};
export const tonoEstado = (e: Estado): string => TONOS[e];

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

/** Permisos de trabajo (Ley 31/1995, art. 16; RD 614/2001 para el riesgo eléctrico; RD 1215/1997). */
export const PERMISOS_TRABAJO: Record<Orden['permiso'], string> = {
  '': 'No hace falta',
  caliente: 'Trabajo en caliente (soldar, cortar, amolar)',
  altura: 'Trabajo en altura',
  confinado: 'Espacio confinado',
  electrico: 'Trabajo eléctrico (sin tensión o en proximidad)',
};

export const RESULTADOS_INSPECCION: Record<Exclude<Orden['resultado_inspeccion'], ''>, string> = {
  favorable: 'Favorable',
  condicionada: 'Condicionada (con defectos a corregir)',
  desfavorable: 'Desfavorable',
};

/**
 * Lo que pregunta el aviso en vez de la prioridad: quien avisa sabe cómo está la máquina, no qué prioridad tiene una
 * orden. Cada respuesta lleva su prioridad; «parada» además marca la máquina como parada.
 */
export const ESTADOS_MAQUINA = [
  { valor: 'parada', texto: 'Está parada: no puede trabajar', prioridad: 1 },
  { valor: 'fallos', texto: 'Funciona, pero con fallos', prioridad: 2 },
  { valor: 'a_ratos', texto: 'Falla a ratos', prioridad: 2 },
  { valor: 'bien', texto: 'Funciona bien, pero hay que mirarlo', prioridad: 3 },
  { valor: 'no_se', texto: 'No lo sé', prioridad: 2 },
] as const;

/** Horas (redondeadas al cuarto de hora) desde un sello del servidor hasta ahora. */
export function horasDesde(s: string, ahora = new Date()): number {
  const t = new Date(`${s.replace(' ', 'T')}Z`).getTime();
  return Number.isNaN(t) ? 0 : Math.max(0, Math.round(((ahora.getTime() - t) / 3_600_000) * 4) / 4);
}

/** Por qué no sigue un aviso. Es lo que le llega a quien avisó, junto con la explicación. */
export const MOTIVOS_RECHAZO = {
  no_es_averia: 'No es una avería',
  falsa_alarma: 'Falsa alarma, comprobada',
  aclarado: 'Resuelto sin tener que hacer una orden',
  no_se_hace: 'No se va a hacer',
  error: 'Aviso equivocado',
  otra_area: 'Lo lleva otra área',
} as const;
export type MotivoRechazo = keyof typeof MOTIVOS_RECHAZO;

/** Para qué es otra orden de la misma avería. */
export const VINCULOS = {
  diagnostico: 'Averiguar qué pasa',
  contencion: 'Arreglo provisional',
  reparacion: 'Reparar',
  verificacion: 'Comprobar',
  relacionada: 'Tiene que ver, pero es otra cosa',
};
