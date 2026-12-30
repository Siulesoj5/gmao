import { fail } from '../../../shared/errors.ts';

/**
 * Expedientes de soporte (ADR 0066): lo que una organización pide al soporte de la plataforma y las intervenciones
 * técnicas de la propia plataforma. Reglas sin base de datos.
 */
export const TIPOS = [
  'incidencia',
  'problema',
  'solicitud',
  'consulta',
  'mejora',
  'seguridad',
  'cambio',
  'mantenimiento',
] as const;
export type Tipo = (typeof TIPOS)[number];
export const ESTADOS = ['abierto', 'en_curso', 'en_espera', 'resuelto', 'cerrado'] as const;
export type Estado = (typeof ESTADOS)[number];

/** Mantenimiento técnico de la plataforma: dónde y de qué clase (aparte de las órdenes de trabajo de las máquinas). */
export const AMBITOS = [
  'infraestructura',
  'base_datos',
  'aplicacion',
  'seguridad',
  'integraciones',
  'almacenamiento',
  'certificados',
  'copias',
] as const;
export const CLASES = ['preventivo', 'correctivo', 'adaptativo', 'perfectivo', 'evolutivo', 'predictivo'] as const;

/**
 * Plazos por prioridad, en horas: primera respuesta y resolución. 1 urgente, 2 alta, 3 normal, 4 baja.
 */
export const PLAZOS: Record<1 | 2 | 3 | 4, { respuesta: number; resolucion: number }> = {
  1: { respuesta: 1, resolucion: 8 },
  2: { respuesta: 4, resolucion: 24 },
  3: { respuesta: 8, resolucion: 72 },
  4: { respuesta: 24, resolucion: 168 },
};
export const NIVEL_MAXIMO = 3;

const sello = (d: Date) => d.toISOString().replace('T', ' ').slice(0, 19);

/** Cuándo vence la primera respuesta y la resolución de un expediente abierto en `desde`. */
export function plazos(prioridad: 1 | 2 | 3 | 4, desde: Date): { respuesta: string; resolucion: string } {
  const p = PLAZOS[prioridad];
  return {
    respuesta: sello(new Date(desde.getTime() + p.respuesta * 3_600_000)),
    resolucion: sello(new Date(desde.getTime() + p.resolucion * 3_600_000)),
  };
}

/**
 * Los cambios de estado. Quien atiende lleva el expediente; quien lo abrió solo puede volver a abrirlo si no está
 * resuelto a su gusto, o cerrarlo cuando está resuelto.
 */
const DE_SOPORTE: Record<Estado, readonly Estado[]> = {
  abierto: ['en_curso', 'en_espera', 'resuelto'],
  en_curso: ['en_espera', 'resuelto'],
  en_espera: ['en_curso', 'resuelto'],
  resuelto: ['en_curso', 'cerrado'],
  cerrado: [],
};
const DE_QUIEN_ABRE: Record<Estado, readonly Estado[]> = {
  abierto: [],
  en_curso: [],
  en_espera: ['en_curso'],
  resuelto: ['en_curso', 'cerrado'],
  cerrado: [],
};

export interface Cierre {
  solucion: string;
  causa_raiz: string;
}

/** Comprueba un cambio de estado; para resolver hace falta la solución, y en un problema, la causa raíz. */
export function comprobarCambio(tipo: Tipo, de: Estado, a: Estado, atiende: boolean, cierre: Cierre): void {
  const permitidos = (atiende ? DE_SOPORTE : DE_QUIEN_ABRE)[de];
  if (!permitidos.includes(a)) fail(409, `Un expediente ${de.replace('_', ' ')} no pasa a ${a.replace('_', ' ')}`);
  if (a === 'resuelto') {
    if (!cierre.solucion) fail(400, 'Para resolverlo, explica la solución');
    if (tipo === 'problema' && !cierre.causa_raiz) fail(400, 'Un problema se resuelve con su causa raíz');
  }
}

/** Lo propio de una intervención técnica, y solo en ellas. */
export function comprobarMantenimiento(tipo: Tipo, ambito: string, clase: string): void {
  if (tipo === 'mantenimiento') {
    if (!(AMBITOS as readonly string[]).includes(ambito)) fail(400, 'Di en qué parte de la plataforma se interviene');
    if (!(CLASES as readonly string[]).includes(clase)) fail(400, 'Di de qué clase es el mantenimiento');
  } else if (ambito || clase) fail(400, 'El ámbito y la clase son solo de las intervenciones técnicas');
}
