import { fail } from '../../../shared/errors.ts';
import type { EstadoOrganizacion } from './estados.ts';

/**
 * Cierre de una organización: revocar los accesos, parar las integraciones, exportar si se autoriza, conservar los
 * datos el plazo puesto y, después, eliminar. Reglas sin base de datos. El cierre solo toca la organización que se
 * cierra: no la empieza si alguna de debajo sigue en uso, y al eliminar no borra la evidencia protegida (auditoría,
 * documentos y archivos se quedan; de las personas se borran los datos personales).
 */

/** Lo guardado del cierre de una organización. */
export interface FilaCierre {
  iniciado: string;
  motivo: string;
  conservar_hasta: string;
  accesos_revocados: string | null;
  integraciones_paradas: string | null;
  exportacion_autorizada: string | null;
  exportado: string | null;
}

/** Lo que sigue abierto: accesos (personas, sesiones, invitaciones, delegaciones, soporte) e integraciones. */
export interface Pendientes {
  accesos: number;
  integraciones: number;
}

export interface PasoCierre {
  clave: 'accesos' | 'integraciones' | 'exportacion' | 'archivo' | 'conservacion';
  nombre: string;
  /** Obligatorio para poder eliminar. */
  obligatorio: boolean;
  hecho: boolean;
  detalle: string;
  falta: string;
}

/** Máximo de días que se pueden conservar los datos (diez años). */
export const MAX_DIAS_CONSERVACION = 3650;

/** La fecha hasta la que se conservan: `desde` (AAAA-MM-DD) más los días. */
export function conservarHasta(desde: string, dias: number): string {
  const d = new Date(`${desde}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Desde qué estados se puede empezar el cierre (se pasa a «en baja» si no lo estaba). */
export const SE_PUEDE_CERRAR: readonly EstadoOrganizacion[] = ['prueba', 'activa', 'suspendida', 'baja'];

/** Rechaza empezar el cierre si alguna organización de debajo sigue en uso: el cierre no afecta a otras. */
export function comprobarInicio(estado: EstadoOrganizacion, hijasEnUso: readonly string[]): void {
  if (!SE_PUEDE_CERRAR.includes(estado)) fail(409, 'Esta organización no se puede cerrar en su estado');
  if (hijasEnUso.length)
    fail(409, `Antes hay que cerrar o mover las organizaciones de debajo que siguen en uso: ${hijasEnUso.join(', ')}`);
}

/** «Queda 1 …» o «Quedan 3 …»; sin nada abierto, que falta confirmarlo con el paso. */
const quedan = (n: number, uno: string, varios: string) =>
  n === 0 ? 'No queda nada abierto: falta confirmarlo' : n === 1 ? `Queda 1 ${uno}` : `Quedan ${n} ${varios}`;
/** AAAA-MM-DD como DD/MM/AAAA, como se leen las fechas en la pantalla. */
const fechaEs = (f: string) => f.slice(0, 10).split('-').reverse().join('/');

export function pasosCierre(estado: EstadoOrganizacion, c: FilaCierre, p: Pendientes, hoy: string): PasoCierre[] {
  const accesos = Boolean(c.accesos_revocados) && p.accesos === 0;
  const integraciones = Boolean(c.integraciones_paradas) && p.integraciones === 0;
  const archivada = estado === 'archivada' || estado === 'eliminada';
  const conservada = hoy >= c.conservar_hasta;
  return [
    {
      clave: 'accesos',
      nombre: 'Revocar los accesos',
      obligatorio: true,
      hecho: accesos,
      detalle: accesos
        ? 'Nadie más entra: personas, invitaciones, delegaciones y soporte revocados'
        : quedan(p.accesos, 'acceso abierto', 'accesos abiertos'),
      falta: 'revocar los accesos',
    },
    {
      clave: 'integraciones',
      nombre: 'Parar las integraciones',
      obligatorio: true,
      hecho: integraciones,
      detalle: integraciones
        ? 'Sus cuentas técnicas están paradas y sus llaves, revocadas'
        : quedan(p.integraciones, 'cuenta técnica o llave activa', 'cuentas técnicas o llaves activas'),
      falta: 'parar las integraciones',
    },
    {
      clave: 'exportacion',
      nombre: 'Exportar los datos',
      obligatorio: false,
      hecho: Boolean(c.exportado),
      detalle: c.exportado
        ? `Exportados el ${fechaEs(c.exportado)}`
        : c.exportacion_autorizada
          ? 'Autorizada; aún sin descargar'
          : 'Pide la autorización de quien administra la organización de arriba',
      falta: 'exportar los datos',
    },
    {
      clave: 'archivo',
      nombre: 'Archivar',
      obligatorio: true,
      hecho: archivada,
      detalle: archivada ? 'Archivada: solo la ve quien la administra' : 'Aún no está archivada',
      falta: 'archivarla',
    },
    {
      clave: 'conservacion',
      nombre: 'Plazo de conservación',
      obligatorio: true,
      hecho: conservada,
      detalle: conservada
        ? `Cumplido el ${fechaEs(c.conservar_hasta)}`
        : `Sus datos se conservan hasta el ${fechaEs(c.conservar_hasta)}`,
      falta: `que pase el plazo de conservación (hasta el ${fechaEs(c.conservar_hasta)})`,
    },
  ];
}

/** Lo que falta para eliminar una organización archivada (vacío si se puede). Sin cierre empezado, falta todo. */
export function faltaParaEliminar(pasos: readonly PasoCierre[] | null): string[] {
  if (!pasos) return ['empezar el cierre'];
  return pasos.filter((p) => p.obligatorio && !p.hecho).map((p) => p.falta);
}
