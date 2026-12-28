import type { Esquema } from '#lib/api/client.ts';

export type EstadoOrganizacion = Esquema<'EstadoOrganizacion'>;

/** Nombres de los siete estados de una organización y qué supone cada uno. */
export const ESTADOS_ORG: Record<EstadoOrganizacion, { nombre: string; ayuda: string }> = {
  alta: { nombre: 'En alta', ayuda: 'Se está configurando: solo entra quien la administra.' },
  prueba: { nombre: 'En prueba', ayuda: 'Periodo de prueba o piloto: funciona entera.' },
  activa: { nombre: 'Activa', ayuda: 'En uso normal.' },
  suspendida: { nombre: 'Suspendida', ayuda: 'Parada temporalmente: se puede consultar, no cambiar.' },
  baja: { nombre: 'En baja', ayuda: 'Ha pedido la baja: se puede consultar y exportar, no cambiar.' },
  archivada: { nombre: 'Archivada', ayuda: 'Guardada sin uso: solo la ve quien la administra.' },
  eliminada: { nombre: 'Eliminada', ayuda: 'Sus datos personales se han borrado y nadie entra.' },
};

/** Los permisos que tiene sentido dar a un administrador con alcance. */
export const PERMISOS_ADMINISTRACION = [
  ['organizaciones.gestionar', 'Administrar la organización (estados, módulos, ajustes, entornos de prueba)'],
  ['usuarios.gestionar', 'Gestionar personas'],
  ['maestros.gestionar', 'Ubicaciones y almacenes de la organización'],
  ['catalogos.gestionar', 'Catálogos comunes de toda la instalación (solo desde la organización central)'],
  ['derechos.gestionar', 'Derechos de uso y cuotas de las organizaciones (solo desde la organización central)'],
  ['ajustes.gestionar', 'Ajustes generales (solo desde la organización central)'],
  ['auditoria.ver', 'Ver la auditoría'],
  ['compras.aprobar', 'Aprobar gastos (permiso económico)'],
  ['costes.ver', 'Ver costes'],
] as const;

export const ESTADOS_SOPORTE = {
  solicitado: 'Pendiente',
  autorizado: 'Autorizado',
  denegado: 'Denegado',
  revocado: 'Revocado',
} as const;
