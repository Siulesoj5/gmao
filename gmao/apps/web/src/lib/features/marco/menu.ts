import type { Permiso } from '../sesion/sesion.svelte.ts';

/** Las secciones del menú y el permiso que hace falta para verlas. Quien no tiene el permiso no ve la entrada. */
export interface Seccion {
  ruta:
    | '/'
    | '/ordenes'
    | '/plan'
    | '/correctivo'
    | '/preventivo'
    | '/averias'
    | '/rondas'
    | '/mejora'
    | '/activos'
    | '/almacen'
    | '/proveedores'
    | '/produccion'
    | '/indicadores'
    | '/costes'
    | '/informe'
    | '/taxonomia'
    | '/maestros'
    | '/usuarios'
    | '/importar'
    | '/configuracion';
  nombre: string;
  permiso: Permiso | null;
  /** Otro permiso que también da acceso. */
  tambien?: Permiso;
  /** El grupo del menú en el que va (los grupos se separan con un título pequeño). */
  grupo: 'Mantenimiento' | 'Recursos' | 'Análisis' | 'Administración' | null;
}

export const SECCIONES: readonly Seccion[] = [
  { ruta: '/', nombre: 'Inicio', permiso: null, grupo: null },
  {
    ruta: '/ordenes',
    nombre: 'Órdenes de trabajo',
    permiso: 'ordenes.avisar',
    tambien: 'ordenes.ver_todas',
    grupo: 'Mantenimiento',
  },
  { ruta: '/plan', nombre: 'Plan semanal', permiso: 'ordenes.planificar', grupo: 'Mantenimiento' },
  { ruta: '/correctivo', nombre: 'Correctivo', permiso: 'ordenes.ver_todas', grupo: 'Mantenimiento' },
  { ruta: '/preventivo', nombre: 'Preventivo', permiso: 'preventivo.ver', grupo: 'Mantenimiento' },
  { ruta: '/averias', nombre: 'Historial de averías', permiso: 'ordenes.ver_todas', grupo: 'Mantenimiento' },
  { ruta: '/rondas', nombre: 'Rondas de medida', permiso: 'preventivo.medir', grupo: 'Mantenimiento' },
  { ruta: '/mejora', nombre: 'Causa raíz y mejora', permiso: 'ordenes.ver_todas', grupo: 'Mantenimiento' },
  { ruta: '/activos', nombre: 'Máquinas', permiso: 'activos.ver', grupo: 'Recursos' },
  { ruta: '/almacen', nombre: 'Almacén', permiso: 'almacen.ver', grupo: 'Recursos' },
  { ruta: '/proveedores', nombre: 'Proveedores', permiso: 'proveedores.ver', grupo: 'Recursos' },
  {
    ruta: '/produccion',
    nombre: 'Producción y OEE',
    permiso: 'produccion.registrar',
    tambien: 'indicadores.ver',
    grupo: 'Recursos',
  },
  { ruta: '/indicadores', nombre: 'Indicadores', permiso: 'indicadores.ver', grupo: 'Análisis' },
  { ruta: '/costes', nombre: 'Costes y presupuesto', permiso: 'costes.ver', grupo: 'Análisis' },
  { ruta: '/informe', nombre: 'Informe mensual', permiso: 'indicadores.ver', grupo: 'Análisis' },
  { ruta: '/taxonomia', nombre: 'Codificación de averías', permiso: 'taxonomia.ver', grupo: 'Análisis' },
  { ruta: '/maestros', nombre: 'Tablas maestras', permiso: 'maestros.gestionar', grupo: 'Administración' },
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

/** Las secciones que ve alguien con estos permisos. «Órdenes» también la ve quien solo consulta. */
export function seccionesPara(permisos: readonly string[]): Seccion[] {
  return SECCIONES.filter(
    (s) =>
      s.permiso === null || permisos.includes(s.permiso) || (s.tambien !== undefined && permisos.includes(s.tambien)),
  );
}

/** Las secciones agrupadas, en el orden del menú, sin grupos vacíos. */
export function gruposPara(permisos: readonly string[]): { grupo: Seccion['grupo']; secciones: Seccion[] }[] {
  const out: { grupo: Seccion['grupo']; secciones: Seccion[] }[] = [];
  for (const s of seccionesPara(permisos)) {
    const ultimo = out.at(-1);
    if (ultimo && ultimo.grupo === s.grupo) ultimo.secciones.push(s);
    else out.push({ grupo: s.grupo, secciones: [s] });
  }
  return out;
}
