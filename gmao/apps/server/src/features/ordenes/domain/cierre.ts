import { fail } from '../../../shared/errors.ts';
import { optionalNumber, optionalText } from '../../../shared/http.ts';

/**
 * Cierre técnico de una orden («terminar»): qué se hizo, cuánto costó y, si es una avería, qué falló y por qué,
 * con los códigos de la taxonomía. En las correctivas los códigos son obligatorios: sin ellos el fallo no sirve para
 * calcular la fiabilidad. En las preventivas y de mejora son opcionales (se rellenan si se encontró algo).
 */

export const TIPOS = ['correctiva', 'preventiva', 'mejora'] as const;
export type Tipo = (typeof TIPOS)[number];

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
}

const codigo = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 10) : null);

export function leerCierre(tipo: Tipo, b: Record<string, unknown>): Cierre {
  const trabajo_realizado = optionalText(b.trabajo_realizado, 4000);
  if (!trabajo_realizado) fail(400, 'Falta describir el trabajo realizado');
  const cierre: Cierre = {
    trabajo_realizado,
    horas_trabajo:
      optionalNumber(b.horas_trabajo, 'Horas de trabajo', 0, 1000) ?? fail(400, 'Faltan las horas de trabajo'),
    horas_parada: optionalNumber(b.horas_parada, 'Horas de parada', 0, 10_000),
    coste_materiales: optionalNumber(b.coste_materiales, 'Coste de materiales', 0, 10_000_000),
    elemento_id: optionalNumber(b.elemento_id, 'Elemento', 1, Number.MAX_SAFE_INTEGER),
    modo: codigo(b.modo),
    mecanismo: codigo(b.mecanismo),
    causa: codigo(b.causa),
    deteccion: codigo(b.deteccion),
  };
  if (tipo === 'correctiva') {
    if (cierre.horas_parada === null) fail(400, 'En una avería hay que indicar las horas de parada');
    const faltan = (['elemento_id', 'modo', 'mecanismo', 'causa', 'deteccion'] as const).filter(
      (k) => cierre[k] === null,
    );
    if (faltan.length) fail(400, `En una avería hay que clasificar el fallo: falta ${faltan.join(', ')}`);
  }
  return cierre;
}
