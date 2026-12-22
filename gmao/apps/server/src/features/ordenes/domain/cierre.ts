import { fail } from '../../../shared/errors.ts';
import { optionalId, optionalNumber, optionalText } from '../../../shared/http.ts';

/**
 * Cierre técnico de una orden («terminar»): qué se hizo, cuánto costó y, si es una avería, qué falló y por qué,
 * con los códigos de la taxonomía. En las correctivas los códigos son obligatorios: sin ellos el fallo no sirve para
 * calcular la fiabilidad. En las preventivas y de mejora son opcionales (se rellenan si se encontró algo).
 */

export const TIPOS = ['correctiva', 'preventiva', 'mejora'] as const;
export type Tipo = (typeof TIPOS)[number];

/**
 * Modalidades de cada tipo, con los términos de la UNE-EN 13306:2018 (apartado 7, «Tipos de mantenimiento»):
 * - Correctivo inmediato (7.8): se hace sin esperar, nada más detectar la avería.
 * - Correctivo diferido (7.7): se aplaza, según unas reglas, a cuando convenga.
 * - Preventivo predeterminado o sistemático (7.3): a intervalos fijos de tiempo o de uso, sin mirar el estado.
 * - Preventivo basado en la condición o condicional (7.4): porque una medida del estado lo pide.
 * - Predictivo (7.5): un mantenimiento basado en la condición que se hace por la previsión de la evolución de las
 *   medidas. La norma lo pone dentro del preventivo, no aparte.
 */
export const MODALIDADES = {
  correctiva: ['inmediato', 'diferido'],
  preventiva: ['sistematico', 'condicional', 'predictivo'],
  mejora: [''],
} as const satisfies Record<Tipo, readonly string[]>;
export type Modalidad = (typeof MODALIDADES)[Tipo][number];

/**
 * La modalidad de una orden nueva. Si no llega: una avería urgente o de prioridad alta (1 o 2) es inmediata y el
 * resto diferida; una preventiva hecha a mano es sistemática.
 */
export function modalidadPara(tipo: Tipo, valor: unknown, prioridad: number): Modalidad {
  const validas: readonly string[] = MODALIDADES[tipo];
  if (valor === undefined || valor === null || valor === '') {
    if (tipo === 'correctiva') return prioridad <= 2 ? 'inmediato' : 'diferido';
    return validas[0] as Modalidad;
  }
  if (typeof valor !== 'string' || !validas.includes(valor)) fail(400, 'Modalidad no válida para ese tipo de orden');
  return valor as Modalidad;
}

/** El código de «Sustituir» en la tabla de tipos de reparación. */
export const SUSTITUIR = 'SUS';

export interface Cierre {
  trabajo_realizado: string;
  horas_trabajo: number;
  horas_parada: number | null;
  coste_materiales: number | null;
  elemento_id: number | null;
  modo: string | null;
  mecanismo: string | null;
  causa: string | null;
  deteccion: string | null;
  /** Qué se hizo con la pieza (tabla `tipos_reparacion`): solo al sustituirla empieza de cero su vida. */
  tipo_reparacion: string | null;
  /** La pieza montada que se ha quitado, y si se ha puesto otra igual en su sitio. Solo al sustituir. */
  componente_id: number | null;
  componente_nuevo: boolean;
  /** Proveedor que ha hecho el trabajo (servicio técnico, subcontrata) y lo que ha cobrado. */
  proveedor_id: number | null;
  coste_externo: number | null;
}

const codigo = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 10) : null);

/**
 * `horasPartes`: si la orden tiene partes de horas (varias personas), sus horas de trabajo son la suma de los partes
 * y no hace falta escribirlas al cerrar.
 */
export function leerCierre(tipo: Tipo, b: Record<string, unknown>, horasPartes: number | null = null): Cierre {
  const trabajo_realizado = optionalText(b.trabajo_realizado, 4000);
  if (!trabajo_realizado) fail(400, 'Falta describir el trabajo realizado');
  const cierre: Cierre = {
    trabajo_realizado,
    horas_trabajo:
      horasPartes ??
      optionalNumber(b.horas_trabajo, 'Horas de trabajo', 0, 1000) ??
      fail(400, 'Faltan las horas de trabajo'),
    horas_parada: optionalNumber(b.horas_parada, 'Horas de parada', 0, 10_000),
    coste_materiales: optionalNumber(b.coste_materiales, 'Coste de materiales', 0, 10_000_000),
    elemento_id: optionalNumber(b.elemento_id, 'Elemento', 1, Number.MAX_SAFE_INTEGER),
    modo: codigo(b.modo),
    mecanismo: codigo(b.mecanismo),
    causa: codigo(b.causa),
    deteccion: codigo(b.deteccion),
    tipo_reparacion: codigo(b.tipo_reparacion),
    componente_id: optionalId(b.componente_id, 'Pieza'),
    componente_nuevo: b.componente_nuevo !== false,
    proveedor_id: optionalNumber(b.proveedor_id, 'Proveedor', 1, Number.MAX_SAFE_INTEGER),
    coste_externo: optionalNumber(b.coste_externo, 'Coste del proveedor', 0, 10_000_000),
  };
  if (cierre.componente_id !== null && cierre.tipo_reparacion !== SUSTITUIR)
    fail(400, 'Solo se quita una pieza montada si la reparación es sustituirla');
  if (tipo === 'correctiva') {
    if (cierre.horas_parada === null) fail(400, 'En una avería hay que indicar las horas de parada');
    const faltan = (['elemento_id', 'modo', 'mecanismo', 'causa', 'deteccion'] as const).filter(
      (k) => cierre[k] === null,
    );
    if (cierre.tipo_reparacion === null) fail(400, 'En una avería hay que indicar el tipo de reparación');
    if (faltan.length) fail(400, `En una avería hay que clasificar el fallo: falta ${faltan.join(', ')}`);
  }
  return cierre;
}
