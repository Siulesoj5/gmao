/** Nombres en pantalla de los expedientes de soporte. */
export const TIPOS = {
  incidencia: 'Incidencia',
  problema: 'Problema',
  solicitud: 'Solicitud',
  consulta: 'Consulta',
  mejora: 'Propuesta de mejora',
  seguridad: 'Seguridad',
  cambio: 'Petición de cambio',
  mantenimiento: 'Mantenimiento técnico',
} as const;
export type TipoExpediente = keyof typeof TIPOS;

export const ESTADOS = {
  abierto: 'Abierto',
  en_curso: 'En curso',
  en_espera: 'Esperando respuesta',
  resuelto: 'Resuelto',
  cerrado: 'Cerrado',
} as const;
export type EstadoExpediente = keyof typeof ESTADOS;

export const PRIORIDADES = { 1: 'Urgente', 2: 'Alta', 3: 'Normal', 4: 'Baja' } as const;

export const AMBITOS = {
  infraestructura: 'Infraestructura',
  base_datos: 'Base de datos',
  aplicacion: 'Aplicación',
  seguridad: 'Seguridad',
  integraciones: 'Integraciones',
  almacenamiento: 'Almacenamiento',
  certificados: 'Certificados',
  copias: 'Copias de seguridad',
} as const;
export const CLASES = {
  preventivo: 'Preventivo',
  correctivo: 'Correctivo',
  adaptativo: 'Adaptativo',
  perfectivo: 'Perfectivo',
  evolutivo: 'Evolutivo',
  predictivo: 'Predictivo',
} as const;

export const tonoEstado = (e: EstadoExpediente): string =>
  e === 'resuelto' || e === 'cerrado' ? 'bien' : e === 'en_espera' ? 'aviso' : 'gris';

/** Quien atiende los expedientes: el soporte y la administración de la plataforma. */
export const atiende = (rol: string | undefined): boolean => rol === 'soporte' || rol === 'plataforma';
