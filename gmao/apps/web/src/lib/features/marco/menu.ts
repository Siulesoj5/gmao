import type { Permiso, Yo } from '../sesion/sesion.svelte.ts';

export type Modulo = Yo['modulos'][number];

/**
 * Las secciones del menú, el permiso que hace falta para verlas y el módulo al que pertenecen. Quien no tiene el
 * permiso no ve la entrada, y tampoco sale si el módulo está apagado en la organización en la que se trabaja.
 */
export interface Seccion {
  ruta:
    | '/'
    | '/panel'
    | '/ordenes'
    | '/plan'
    | '/correctivo'
    | '/preventivo'
    | '/averias'
    | '/rondas'
    | '/mejora'
    | '/sugerencias'
    | '/activos'
    | '/almacen'
    | '/proveedores'
    | '/produccion'
    | '/indicadores'
    | '/costes'
    | '/informe'
    | '/taxonomia'
    | '/maestros'
    | '/administracion'
    | '/usuarios'
    | '/importar'
    | '/configuracion';
  nombre: string;
  permiso: Permiso | null;
  /** Otro permiso que también da acceso. */
  tambien?: Permiso;
  /** El módulo que tiene que estar activado. */
  modulo?: Modulo;
  /** El grupo del menú en el que va (los grupos se separan con un título pequeño). */
  grupo: 'Mantenimiento' | 'Recursos' | 'Análisis' | 'Administración' | null;
}

export const SECCIONES: readonly Seccion[] = [
  { ruta: '/', nombre: 'Inicio', permiso: null, grupo: null },
  { ruta: '/panel', nombre: 'Panel de control', permiso: 'panel.ver', grupo: null },
  {
    ruta: '/ordenes',
    nombre: 'Órdenes de trabajo',
    permiso: 'ordenes.avisar',
    tambien: 'ordenes.ver_todas',
    grupo: 'Mantenimiento',
  },
  { ruta: '/plan', nombre: 'Plan semanal', permiso: 'ordenes.planificar', modulo: 'plan', grupo: 'Mantenimiento' },
  {
    ruta: '/correctivo',
    nombre: 'Correctivo',
    permiso: 'ordenes.ver_todas',
    modulo: 'correctivo',
    grupo: 'Mantenimiento',
  },
  {
    ruta: '/preventivo',
    nombre: 'Preventivo',
    permiso: 'preventivo.ver',
    modulo: 'preventivo',
    grupo: 'Mantenimiento',
  },
  {
    ruta: '/averias',
    nombre: 'Historial de averías',
    permiso: 'ordenes.ver_todas',
    modulo: 'correctivo',
    grupo: 'Mantenimiento',
  },
  {
    ruta: '/rondas',
    nombre: 'Rondas de medida',
    permiso: 'preventivo.medir',
    modulo: 'rondas',
    grupo: 'Mantenimiento',
  },
  {
    ruta: '/mejora',
    nombre: 'Causa raíz y mejora',
    permiso: 'ordenes.ver_todas',
    modulo: 'mejora',
    grupo: 'Mantenimiento',
  },
  {
    ruta: '/sugerencias',
    nombre: 'Buzón de sugerencias',
    permiso: 'sugerencias.enviar',
    tambien: 'sugerencias.gestionar',
    modulo: 'sugerencias',
    grupo: 'Mantenimiento',
  },
  { ruta: '/activos', nombre: 'Máquinas', permiso: 'activos.ver', grupo: 'Recursos' },
  { ruta: '/almacen', nombre: 'Almacén', permiso: 'almacen.ver', modulo: 'almacen', grupo: 'Recursos' },
  {
    ruta: '/proveedores',
    nombre: 'Proveedores',
    permiso: 'proveedores.ver',
    modulo: 'proveedores',
    grupo: 'Recursos',
  },
  {
    ruta: '/produccion',
    nombre: 'Producción y OEE',
    permiso: 'produccion.registrar',
    tambien: 'indicadores.ver',
    modulo: 'produccion',
    grupo: 'Recursos',
  },
  {
    ruta: '/indicadores',
    nombre: 'Indicadores',
    permiso: 'indicadores.ver',
    modulo: 'indicadores',
    grupo: 'Análisis',
  },
  { ruta: '/costes', nombre: 'Costes y presupuesto', permiso: 'costes.ver', modulo: 'costes', grupo: 'Análisis' },
  {
    ruta: '/informe',
    nombre: 'Informe mensual',
    permiso: 'indicadores.ver',
    modulo: 'indicadores',
    grupo: 'Análisis',
  },
  { ruta: '/taxonomia', nombre: 'Codificación de averías', permiso: 'taxonomia.ver', grupo: 'Análisis' },
  { ruta: '/maestros', nombre: 'Tablas maestras', permiso: 'maestros.gestionar', grupo: 'Administración' },
  {
    ruta: '/administracion',
    nombre: 'Organizaciones',
    permiso: 'organizaciones.gestionar',
    grupo: 'Administración',
  },
  { ruta: '/usuarios', nombre: 'Personas', permiso: 'usuarios.gestionar', grupo: 'Administración' },
  {
    ruta: '/importar',
    nombre: 'Cargar desde Excel',
    permiso: 'activos.editar',
    tambien: 'almacen.gestionar',
    grupo: 'Administración',
  },
  { ruta: '/configuracion', nombre: 'Configuración', permiso: 'ajustes.gestionar', grupo: 'Administración' },
];

/**
 * Las secciones que ve alguien con estos permisos y estos módulos activados (sin `modulos`, todos). «Órdenes» también
 * la ve quien solo consulta.
 */
export function seccionesPara(permisos: readonly string[], modulos?: readonly string[]): Seccion[] {
  return SECCIONES.filter(
    (s) =>
      (s.permiso === null ||
        permisos.includes(s.permiso) ||
        (s.tambien !== undefined && permisos.includes(s.tambien))) &&
      (s.modulo === undefined || modulos === undefined || modulos.includes(s.modulo)),
  );
}

/** Las secciones agrupadas, en el orden del menú, sin grupos vacíos. */
export function gruposPara(
  permisos: readonly string[],
  modulos?: readonly string[],
): { grupo: Seccion['grupo']; secciones: Seccion[] }[] {
  const out: { grupo: Seccion['grupo']; secciones: Seccion[] }[] = [];
  for (const s of seccionesPara(permisos, modulos)) {
    const ultimo = out.at(-1);
    if (ultimo && ultimo.grupo === s.grupo) ultimo.secciones.push(s);
    else out.push({ grupo: s.grupo, secciones: [s] });
  }
  return out;
}
