import { type EstadoDerecho, soloLecturaPorDerecho } from '../../derechos/domain/reglas.ts';
import { fail } from '../../../shared/errors.ts';
import { acceso, type EstadoOrganizacion, NOMBRES_ESTADO, pideMotivo } from './estados.ts';

/**
 * Puesta en marcha de una organización: los pasos para dejarla lista, cuáles son obligatorios y cómo va. Reglas sin
 * base de datos. Una organización «en alta» no pasa a prueba ni a activa mientras falte un paso obligatorio; los
 * recomendados se avisan, pero no frenan.
 */

/** Lo que hace falta saber de la organización para ver cómo va su puesta en marcha. */
export interface DatosParaActivar {
  /** Tiene una persona responsable y sigue activa. */
  responsable: boolean;
  /** Estado de la organización de arriba (null si no tiene). */
  estadoPadre: EstadoOrganizacion | null;
  /** Cómo está hoy el derecho de uso que le vale (el suyo o el heredado). */
  derecho: EstadoDerecho;
}

export interface DatosPuestaEnMarcha extends DatosParaActivar {
  /** Versiones de configuración guardadas en la propia organización (a mano o con una plantilla). */
  versionesConfiguracion: number;
  /** Plantillas de configuración que se le pueden aplicar. */
  plantillas: number;
  personas: number;
  invitaciones: number;
  ubicaciones: number;
}

/** Apartado de la ficha de la organización donde se hace cada paso (o null si es en otra pantalla). */
export type Apartado = 'datos' | 'configuracion' | 'derechos' | 'administradores';

export interface PasoPuestaEnMarcha {
  clave: 'responsable' | 'arriba' | 'derecho' | 'configuracion' | 'personas' | 'ubicaciones';
  nombre: string;
  obligatorio: boolean;
  hecho: boolean;
  /** Cómo está, en palabras de la persona. */
  detalle: string;
  /** Lo que se dice cuando falta (para el mensaje que impide activarla). */
  falta: string;
  apartado: Apartado | null;
  ruta: string | null;
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

const NOMBRES_DERECHO: Record<EstadoDerecho, string> = {
  sin_derecho: 'no hay ninguno puesto, así que no se limita nada',
  vigente: 'vigente',
  gracia: 'en los días de gracia',
  caducado: 'caducado',
  por_empezar: 'aún no ha empezado',
  suspendido: 'suspendido',
};

/** Los pasos obligatorios: sin ellos no se puede empezar a usar la organización. */
export function pasosObligatorios(d: DatosParaActivar): PasoPuestaEnMarcha[] {
  const pasos: PasoPuestaEnMarcha[] = [
    {
      clave: 'responsable',
      nombre: 'Persona responsable',
      obligatorio: true,
      hecho: d.responsable,
      detalle: d.responsable ? 'Tiene una persona responsable activa' : 'Elige quién responde de esta organización',
      falta: 'una persona responsable (activa)',
      apartado: 'datos',
      ruta: null,
    },
  ];
  if (d.estadoPadre) {
    const enUso = acceso(d.estadoPadre) === 'todos';
    const estado = NOMBRES_ESTADO[d.estadoPadre].toLowerCase();
    pasos.push({
      clave: 'arriba',
      nombre: 'Organización de arriba en uso',
      obligatorio: true,
      hecho: enUso,
      detalle: enUso ? `La de arriba está ${estado}` : `La de arriba está ${estado}: hay que ponerla en uso antes`,
      falta: `que la organización de arriba esté en uso (está ${estado})`,
      apartado: null,
      ruta: null,
    });
  }
  const derechoOk = !soloLecturaPorDerecho({ estado: d.derecho });
  pasos.push({
    clave: 'derecho',
    nombre: 'Derecho de uso',
    obligatorio: true,
    hecho: derechoOk,
    detalle: `El derecho de uso que le vale: ${NOMBRES_DERECHO[d.derecho]}`,
    falta: `un derecho de uso que deje trabajar (está ${NOMBRES_DERECHO[d.derecho]})`,
    apartado: 'derechos',
    ruta: null,
  });
  return pasos;
}

/** Todos los pasos, primero los obligatorios y luego los recomendados. */
export function pasosPuestaEnMarcha(d: DatosPuestaEnMarcha): PasoPuestaEnMarcha[] {
  const configuracion = d.versionesConfiguracion > 0;
  const gente = d.personas + d.invitaciones > 0;
  return [
    ...pasosObligatorios(d),
    {
      clave: 'configuracion',
      nombre: 'Módulos y ajustes',
      obligatorio: false,
      hecho: configuracion,
      detalle: configuracion
        ? 'Tiene configuración propia'
        : d.plantillas
          ? `Lo hereda todo de arriba. Hay ${plural(d.plantillas, 'plantilla', 'plantillas')} que puedes aplicar`
          : 'Lo hereda todo de arriba',
      falta: 'módulos y ajustes propios',
      apartado: 'configuracion',
      ruta: null,
    },
    {
      clave: 'personas',
      nombre: 'Personas',
      obligatorio: false,
      hecho: gente,
      detalle: gente
        ? `${plural(d.personas, 'persona', 'personas')}, ${plural(d.invitaciones, 'invitación pendiente', 'invitaciones pendientes')}`
        : 'Aún no hay nadie de esta organización',
      falta: 'alguna persona de la organización',
      apartado: null,
      ruta: '/usuarios',
    },
    {
      clave: 'ubicaciones',
      nombre: 'Ubicaciones',
      obligatorio: false,
      hecho: d.ubicaciones > 0,
      detalle: d.ubicaciones
        ? plural(d.ubicaciones, 'ubicación', 'ubicaciones')
        : 'Aún no hay ninguna: las máquinas necesitan dónde estar',
      falta: 'alguna ubicación',
      apartado: null,
      ruta: '/maestros?tabla=ubicaciones',
    },
  ];
}

export interface Preparacion {
  /** lista: no falta nada; usable: falta algo recomendado; incompleta: falta algo obligatorio. */
  estado: 'lista' | 'usable' | 'incompleta';
  hechos: number;
  total: number;
  /** Porcentaje de pasos hechos, redondeado hacia abajo (no se dice 100 % si falta uno). */
  porcentaje: number;
  /** Lo obligatorio que falta. */
  falta: string[];
}

export function preparacion(pasos: readonly PasoPuestaEnMarcha[]): Preparacion {
  const hechos = pasos.filter((p) => p.hecho).length;
  const falta = pasos.filter((p) => p.obligatorio && !p.hecho).map((p) => p.falta);
  return {
    estado: falta.length ? 'incompleta' : hechos === pasos.length ? 'lista' : 'usable',
    hechos,
    total: pasos.length,
    porcentaje: pasos.length ? Math.floor((hechos * 100) / pasos.length) : 100,
    falta,
  };
}

/**
 * Lo que falta para poder pasar de `de` a `a` (vacío si nada). Se comprueba al empezar a usarla (desde «alta»); las
 * reactivaciones piden en cambio un motivo.
 */
export function faltaParaActivar(de: EstadoOrganizacion, a: EstadoOrganizacion, d: DatosParaActivar): string[] {
  if (de !== 'alta' || (a !== 'activa' && a !== 'prueba')) return [];
  return pasosObligatorios(d)
    .filter((p) => !p.hecho)
    .map((p) => p.falta);
}

/** Rechaza el paso si falta un motivo que se pide o algo obligatorio para empezar a usarla. */
export function comprobarRequisitos(
  de: EstadoOrganizacion,
  a: EstadoOrganizacion,
  motivo: string,
  d: DatosParaActivar,
): void {
  if (pideMotivo(de, a) && !motivo.trim()) fail(400, 'Este cambio de estado necesita un motivo');
  const falta = faltaParaActivar(de, a, d);
  if (falta.length) fail(409, `Para pasar a «${NOMBRES_ESTADO[a].toLowerCase()}» falta ${falta.join(' y ')}`);
}
