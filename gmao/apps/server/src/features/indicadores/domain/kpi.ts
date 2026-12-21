/**
 * Indicadores básicos de mantenimiento de un periodo.
 *
 * Definiciones (UNE-EN 13306:2018, terminología de mantenimiento):
 * - MTBF, tiempo medio entre fallos: tiempo de funcionamiento / número de fallos.
 * - MTTR, tiempo medio de restablecimiento: tiempo total de parada por fallo / número de fallos.
 * - Disponibilidad operativa: tiempo de funcionamiento / (tiempo de funcionamiento + tiempo de parada por fallo).
 *
 * Proporción de mantenimiento preventivo (indicador del tipo de los de la UNE-EN 15341:2019+A1:2022): horas de trabajo en
 * preventivo / horas de trabajo totales de mantenimiento, en %.
 *
 * Aquí «fallo» es una orden correctiva terminada o cerrada en el periodo, y el tiempo de funcionamiento son las horas
 * de uso registradas. Sin fallos, MTBF y MTTR no se pueden calcular (null), no son infinito ni cero.
 */

export interface DatosPeriodo {
  horasFuncionamiento: number;
  fallos: number;
  horasParadaFallos: number;
  horasTrabajoPreventivo: number;
  horasTrabajoTotal: number;
}

export interface Indicadores {
  mtbf: number | null;
  mttr: number | null;
  disponibilidad: number | null;
  porcentaje_preventivo: number | null;
}

const redondear = (x: number, decimales: number) => Math.round(x * 10 ** decimales) / 10 ** decimales;

export function indicadores(d: DatosPeriodo): Indicadores {
  const conFallos = d.fallos > 0;
  const tiempoTotal = d.horasFuncionamiento + d.horasParadaFallos;
  return {
    mtbf: conFallos ? redondear(d.horasFuncionamiento / d.fallos, 1) : null,
    mttr: conFallos ? redondear(d.horasParadaFallos / d.fallos, 2) : null,
    disponibilidad: tiempoTotal > 0 ? redondear((100 * d.horasFuncionamiento) / tiempoTotal, 2) : null,
    porcentaje_preventivo:
      d.horasTrabajoTotal > 0 ? redondear((100 * d.horasTrabajoPreventivo) / d.horasTrabajoTotal, 1) : null,
  };
}
