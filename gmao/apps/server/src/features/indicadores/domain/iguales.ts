import { indicadores } from './kpi.ts';

/**
 * Comparar máquinas equivalentes, sin base de datos (ADR 0192). MTBF, MTTR y disponibilidad se calculan con las mismas
 * fórmulas que en el resto de la aplicación (UNE-EN 13306:2018; ver kpi.ts). Las del conjunto salen de sumar horas y
 * averías, no de hacer la media de las medias: así cuenta más la máquina que más ha trabajado.
 */
export interface DatosMaquina {
  id: number;
  codigo: string;
  nombre: string;
  horas: number;
  averias: number;
  /** De las averías, las que dicen cuánto estuvo parada. */
  con_parada: number;
  horas_parada: number;
}

/** Falla bastante más que las demás: más del doble de averías por hora y al menos tres, para que no sea casualidad. */
export const MINIMO_AVERIAS = 3;
export const VECES = 2;

const medir = (x: Omit<DatosMaquina, 'id' | 'codigo' | 'nombre'>) => {
  const { mtbf, mttr, disponibilidad } = indicadores({
    ...{ horasFuncionamiento: x.horas, fallos: x.averias, fallosConParada: x.con_parada },
    ...{ horasParadaFallos: x.horas_parada, horasTrabajoPreventivo: 0, horasTrabajoTotal: 0 },
  });
  return { mtbf, mttr, disponibilidad };
};
const sumar = (l: readonly DatosMaquina[]) => ({
  horas: l.reduce((s, x) => s + x.horas, 0),
  averias: l.reduce((s, x) => s + x.averias, 0),
  con_parada: l.reduce((s, x) => s + x.con_parada, 0),
  horas_parada: l.reduce((s, x) => s + x.horas_parada, 0),
});

export function compararIguales(l: readonly DatosMaquina[]) {
  const maquinas = l.map((x) => {
    // Sin horas apuntadas no se sabe cuánto ha trabajado, y no cuenta para comparar.
    const resto = sumar(l.filter((y) => y.id !== x.id && y.horas > 0));
    const veces =
      x.horas > 0 && resto.horas > 0 && resto.averias > 0 ? x.averias / x.horas / (resto.averias / resto.horas) : null;
    return {
      ...x,
      ...medir(x),
      veces: veces === null ? null : Math.round(veces * 10) / 10,
      falla_mas: x.averias >= MINIMO_AVERIAS && veces !== null && veces > VECES,
    };
  });
  const conHoras = l.filter((x) => x.horas > 0);
  // El tiempo de reparar no necesita las horas de uso.
  return {
    maquinas,
    conjunto: { ...sumar(l), ...medir(sumar(conHoras)), mttr: medir(sumar(l)).mttr },
    sin_horas: l.length - conHoras.length,
  };
}
