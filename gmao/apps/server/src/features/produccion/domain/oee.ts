/**
 * Eficacia global del equipo (OEE) según la ISO 22400-2:2014, «Automation systems and integration — Key performance
 * indicators (KPIs) for manufacturing operations management — Part 2: Definitions and descriptions»:
 *
 * - Disponibilidad = APT / PBT: tiempo real de producción entre tiempo planificado de trabajo.
 * - Eficacia (rendimiento) = PRI × PQ / APT: tiempo de ciclo ideal por pieza por piezas producidas, entre el tiempo
 *   real de producción.
 * - Calidad = GQ / PQ: piezas buenas entre piezas producidas.
 * - OEE = Disponibilidad × Eficacia × Calidad (que es lo mismo que GQ × PRI / PBT).
 *
 * Aquí APT = PBT − paradas (todo el tiempo planificado en que la máquina no produjo: averías, ajustes, falta de
 * material). Los tiempos van en minutos y el ciclo ideal en segundos por pieza. Los ratios van de 0 a 1 con 4
 * decimales; la eficacia puede pasar de 1 si el ciclo ideal está mal puesto, y no se recorta para que se vea.
 */

export interface RegistroProduccion {
  /** PBT, minutos. */
  minutos_planificados: number;
  minutos_parada: number;
  /** PQ */
  piezas: number;
  /** GQ */
  piezas_buenas: number;
}

export interface Oee {
  disponibilidad: number | null;
  rendimiento: number | null;
  calidad: number | null;
  oee: number | null;
}

const r4 = (x: number) => Math.round(x * 10_000) / 10_000;
const ratio = (a: number, b: number): number | null => (b > 0 ? r4(a / b) : null);

/** Sumas de un conjunto de registros de una misma máquina. */
export function sumar(registros: readonly RegistroProduccion[]): RegistroProduccion {
  return registros.reduce(
    (s, r) => ({
      minutos_planificados: s.minutos_planificados + r.minutos_planificados,
      minutos_parada: s.minutos_parada + r.minutos_parada,
      piezas: s.piezas + r.piezas,
      piezas_buenas: s.piezas_buenas + r.piezas_buenas,
    }),
    { minutos_planificados: 0, minutos_parada: 0, piezas: 0, piezas_buenas: 0 },
  );
}

/** El OEE de una máquina. Sin ciclo ideal no hay eficacia ni OEE, pero sí disponibilidad y calidad. */
export function oee(t: RegistroProduccion, cicloIdealS: number | null): Oee {
  const apt = t.minutos_planificados - t.minutos_parada;
  const disponibilidad = ratio(apt, t.minutos_planificados);
  const calidad = ratio(t.piezas_buenas, t.piezas);
  const rendimiento = cicloIdealS ? ratio((cicloIdealS * t.piezas) / 60, apt) : null;
  const total = cicloIdealS ? ratio((cicloIdealS * t.piezas_buenas) / 60, t.minutos_planificados) : null;
  return { disponibilidad, rendimiento, calidad, oee: total };
}

/**
 * El OEE de varias máquinas juntas. Las piezas de máquinas distintas no se pueden sumar, así que se suman en tiempo
 * (piezas × ciclo ideal), como en la definición. Solo entran en la eficacia, la calidad y el OEE las máquinas con
 * ciclo ideal; en la disponibilidad entran todas.
 */
export function oeeConjunto(maquinas: readonly { totales: RegistroProduccion; ciclo_ideal_s: number | null }[]): Oee {
  const todas = sumar(maquinas.map((m) => m.totales));
  const conCiclo = maquinas.filter((m) => m.ciclo_ideal_s);
  const pbt = conCiclo.reduce((s, m) => s + m.totales.minutos_planificados, 0);
  const apt = conCiclo.reduce((s, m) => s + m.totales.minutos_planificados - m.totales.minutos_parada, 0);
  const hecho = conCiclo.reduce((s, m) => s + (m.ciclo_ideal_s! * m.totales.piezas) / 60, 0);
  const bueno = conCiclo.reduce((s, m) => s + (m.ciclo_ideal_s! * m.totales.piezas_buenas) / 60, 0);
  return {
    disponibilidad: ratio(todas.minutos_planificados - todas.minutos_parada, todas.minutos_planificados),
    rendimiento: conCiclo.length ? ratio(hecho, apt) : null,
    calidad: conCiclo.length ? ratio(bueno, hecho) : ratio(todas.piezas_buenas, todas.piezas),
    oee: conCiclo.length ? ratio(bueno, pbt) : null,
  };
}

/** Valida un registro: las paradas no pasan del tiempo planificado ni las piezas buenas de las hechas. */
export function errorRegistro(r: RegistroProduccion): string | null {
  if (r.minutos_planificados <= 0) return 'El tiempo planificado tiene que ser mayor que cero';
  if (r.minutos_parada > r.minutos_planificados) return 'Las paradas no pueden pasar del tiempo planificado';
  if (r.piezas_buenas > r.piezas) return 'Las piezas buenas no pueden ser más que las hechas';
  return null;
}
