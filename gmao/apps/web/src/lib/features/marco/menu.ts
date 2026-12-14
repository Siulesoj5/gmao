import type { Permiso } from '../sesion/sesion.svelte.ts';

/** Las secciones del menú y el permiso que hace falta para verlas. Quien no tiene el permiso no ve la entrada. */
export interface Seccion {
  ruta: '/' | '/ordenes' | '/activos' | '/preventivo' | '/indicadores' | '/taxonomia' | '/usuarios' | '/configuracion';
  nombre: string;
  permiso: Permiso | null;
}

export const SECCIONES: readonly Seccion[] = [
  { ruta: '/', nombre: 'Inicio', permiso: null },
  { ruta: '/ordenes', nombre: 'Órdenes de trabajo', permiso: 'ordenes.avisar' },
  { ruta: '/activos', nombre: 'Máquinas', permiso: 'activos.ver' },
  { ruta: '/preventivo', nombre: 'Preventivo', permiso: 'preventivo.ver' },
  { ruta: '/indicadores', nombre: 'Indicadores', permiso: 'indicadores.ver' },
  { ruta: '/taxonomia', nombre: 'Taxonomía de fallos', permiso: 'taxonomia.ver' },
  { ruta: '/usuarios', nombre: 'Personas', permiso: 'usuarios.gestionar' },
  { ruta: '/configuracion', nombre: 'Configuración', permiso: 'ajustes.gestionar' },
];

/** Las secciones que ve alguien con estos permisos. «Órdenes» también la ve quien solo consulta. */
export function seccionesPara(permisos: readonly string[]): Seccion[] {
  return SECCIONES.filter(
    (s) =>
      s.permiso === null ||
      permisos.includes(s.permiso) ||
      (s.ruta === '/ordenes' && permisos.includes('ordenes.ver_todas')),
  );
}
