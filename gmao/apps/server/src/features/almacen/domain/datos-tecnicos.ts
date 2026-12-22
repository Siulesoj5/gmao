import { fail } from '../../../shared/errors.ts';
import { oneOf, optionalNumber } from '../../../shared/http.ts';

/**
 * Datos técnicos de rodamientos y husillos de bolas, tal como vienen en el catálogo del fabricante. Medidas en mm,
 * cargas en kN y velocidades en rpm. Son los que piden la ISO 281:2007 (vida de rodamientos) y la ISO 3408-5:2006 (vida
 * de husillos de bolas), y la geometría para las frecuencias de defecto.
 */

export const TIPOS_RODAMIENTO = [
  'rigido_bolas',
  'contacto_angular',
  'rotula_bolas',
  'rodillos_cilindricos',
  'rodillos_conicos',
  'rotula_rodillos',
  'agujas',
  'axial',
] as const;

/** Clases de tolerancia de los husillos de bolas (ISO 3408-3:2006). */
export const CLASES_HUSILLO = [0, 1, 3, 5, 7, 10] as const;

/** Un número mayor que cero, o null si no se ha puesto. */
function positivo(v: unknown, campo: string, max: number): number | null {
  const n = optionalNumber(v, campo, 0, max);
  if (n === 0) fail(400, `${campo}: tiene que ser mayor que cero`);
  return n;
}
const obligatorio = (v: unknown, campo: string, max: number) => positivo(v, campo, max) ?? fail(400, `Falta: ${campo}`);

export function camposRodamiento(b: Record<string, unknown>) {
  const f = {
    tipo: oneOf(b.tipo, TIPOS_RODAMIENTO, 'Tipo de rodamiento'),
    diametro_interior: obligatorio(b.diametro_interior, 'Diámetro interior', 5000),
    diametro_exterior: obligatorio(b.diametro_exterior, 'Diámetro exterior', 5000),
    ancho: positivo(b.ancho, 'Ancho', 2000),
    carga_dinamica: positivo(b.carga_dinamica, 'Capacidad de carga dinámica', 100_000),
    carga_estatica: positivo(b.carga_estatica, 'Capacidad de carga estática', 100_000),
    carga_fatiga: positivo(b.carga_fatiga, 'Carga límite de fatiga', 100_000),
    velocidad_limite: positivo(b.velocidad_limite, 'Velocidad límite', 1_000_000),
    elementos: positivo(b.elementos, 'Número de elementos rodantes', 500),
    diametro_elemento: positivo(b.diametro_elemento, 'Diámetro del elemento rodante', 1000),
    diametro_paso: positivo(b.diametro_paso, 'Diámetro de paso', 5000),
    angulo_contacto: optionalNumber(b.angulo_contacto, 'Ángulo de contacto', 0, 90) ?? 0,
  };
  if (f.diametro_exterior <= f.diametro_interior) fail(400, 'El diámetro exterior tiene que ser mayor que el interior');
  if (f.elementos !== null && !Number.isInteger(f.elementos))
    fail(400, 'El número de elementos rodantes tiene que ser entero');
  if (f.diametro_paso !== null && (f.diametro_paso <= f.diametro_interior || f.diametro_paso >= f.diametro_exterior))
    fail(400, 'El diámetro de paso tiene que estar entre el interior y el exterior');
  if (f.diametro_elemento !== null && f.diametro_elemento >= (f.diametro_exterior - f.diametro_interior) / 2)
    fail(400, 'El elemento rodante no cabe entre los dos aros');
  return f;
}

export function camposHusillo(b: Record<string, unknown>) {
  const clase = optionalNumber(b.clase_tolerancia, 'Clase de tolerancia', 0, 10);
  if (clase !== null && !(CLASES_HUSILLO as readonly number[]).includes(clase))
    fail(400, `La clase de tolerancia es una de estas: ${CLASES_HUSILLO.join(', ')} (ISO 3408-3)`);
  const f = {
    diametro_nominal: obligatorio(b.diametro_nominal, 'Diámetro nominal', 1000),
    paso: obligatorio(b.paso, 'Paso', 1000),
    diametro_bola: positivo(b.diametro_bola, 'Diámetro de las bolas', 200),
    vueltas_cargadas: positivo(b.vueltas_cargadas, 'Vueltas de bolas cargadas', 100),
    longitud_roscada: positivo(b.longitud_roscada, 'Longitud roscada', 100_000),
    clase_tolerancia: clase,
    carga_dinamica: positivo(b.carga_dinamica, 'Capacidad de carga dinámica', 100_000),
    carga_estatica: positivo(b.carga_estatica, 'Capacidad de carga estática', 100_000),
    velocidad_limite: positivo(b.velocidad_limite, 'Velocidad límite', 1_000_000),
  };
  if (f.diametro_bola !== null && f.diametro_bola >= f.diametro_nominal)
    fail(400, 'La bola no puede ser mayor que el husillo');
  return f;
}

export interface FrecuenciasDefecto {
  /** Defecto en la pista exterior (BPFO). */
  pista_exterior: number;
  /** Defecto en la pista interior (BPFI). */
  pista_interior: number;
  /** Giro del elemento rodante sobre sí mismo (BSF). */
  elemento: number;
  /** Giro de la jaula (FTF). */
  jaula: number;
}

/**
 * Frecuencias de defecto de un rodamiento, en veces por cada vuelta del eje: multiplicadas por las vueltas por segundo
 * dan Hz. Con la pista exterior fija y sin deslizamiento; en la práctica se desvían un 1 o 2 %.
 *
 * Fuente: R. B. Randall y J. Antoni, «Rolling element bearing diagnostics — A tutorial», Mechanical Systems and Signal
 * Processing 25 (2011) 485-520, ecuaciones 1 a 4.
 */
export function frecuenciasDefecto(g: {
  elementos: number | null;
  diametro_elemento: number | null;
  diametro_paso: number | null;
  angulo_contacto: number;
}): FrecuenciasDefecto | null {
  if (!g.elementos || !g.diametro_elemento || !g.diametro_paso) return null;
  const k = (g.diametro_elemento / g.diametro_paso) * Math.cos((g.angulo_contacto * Math.PI) / 180);
  return {
    pista_exterior: (g.elementos / 2) * (1 - k),
    pista_interior: (g.elementos / 2) * (1 + k),
    elemento: (g.diametro_paso / (2 * g.diametro_elemento)) * (1 - k * k),
    jaula: (1 - k) / 2,
  };
}
