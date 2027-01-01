import { type Nivel, pasa, type Sentido } from '../../preventivo/domain/condicion.ts';

/** Las técnicas de vigilancia del estado de una máquina (ISO 17359:2018, anexo A). */
export const TECNICAS = ['vibraciones', 'termografia', 'aceite', 'ultrasonidos', 'electrico', 'otra'] as const;
/** Lo que dice el informe: nada raro, seguir mirándolo o hacer algo. */
export const RESULTADOS = ['bien', 'vigilar', 'actuar'] as const;
export const CONFIANZAS = ['alta', 'media', 'baja'] as const;
export const MAX_MEDIDAS = 40;

export interface Medida {
  valor: number;
  sentido: Sentido;
  alerta: number | null;
  alarma: number | null;
}

/** En qué nivel está una medida con los límites que trae. Sin límites no se dice nada: no hay valores universales. */
export function nivelDe(m: Medida): Nivel {
  if (m.alarma !== null && pasa(m.sentido, m.valor, m.alarma)) return 'alarma';
  if (m.alerta !== null && pasa(m.sentido, m.valor, m.alerta)) return 'alerta';
  return m.alerta === null && m.alarma === null ? 'sin_datos' : 'normal';
}
