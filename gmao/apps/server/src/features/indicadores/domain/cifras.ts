import type { Permiso } from '../../usuarios/domain/roles.ts';

/** Las cifras con las que se puede hacer un indicador propio. Las saca infra/medir.ts, las mismas que usa el catálogo. */
export interface Cifra {
  nombre: string;
  /** En qué se mide: horas, euros o un recuento. */
  en: 'h' | '€' | '';
  /** `corte`: lo que hay el último día. */
  corte?: true;
  /** Es de toda la organización: no se puede ver de una máquina. */
  solo_todo?: true;
  permiso?: Permiso;
  modulo?: 'preventivo' | 'mejora' | 'almacen';
}
const calidad = { permiso: 'ordenes.ver_todas', modulo: 'mejora' } as const;
const almacen = { permiso: 'almacen.ver', modulo: 'almacen', solo_todo: true } as const;

export const CIFRAS = {
  horas_uso: { nombre: 'Horas de uso', en: 'h' },
  averias: { nombre: 'Averías terminadas', en: '' },
  averias_con_parada: { nombre: 'Averías que dicen cuánto estuvo parada la máquina', en: '' },
  horas_parada: { nombre: 'Horas de parada por avería', en: 'h' },
  ordenes_terminadas: { nombre: 'Órdenes terminadas', en: '' },
  horas_trabajo: { nombre: 'Horas de trabajo de las órdenes terminadas', en: 'h' },
  horas_preventivo: { nombre: 'Horas de trabajo en preventivo', en: 'h' },
  coste: { nombre: 'Coste de las órdenes terminadas', en: '€', permiso: 'costes.ver' },
  averias_con_plazo: { nombre: 'Averías con el plazo en el periodo', en: '' },
  averias_a_tiempo: { nombre: 'Averías resueltas a tiempo', en: '' },
  ordenes_pendientes: { nombre: 'Órdenes sin terminar', en: '', corte: true },
  horas_pendientes: { nombre: 'Horas previstas sin terminar', en: 'h', corte: true },
  preventivas: { nombre: 'Preventivas que había que hacer', en: '', modulo: 'preventivo' },
  preventivas_a_tiempo: { nombre: 'Preventivas hechas a tiempo', en: '', modulo: 'preventivo' },
  preventivas_canceladas: { nombre: 'Preventivas canceladas', en: '', modulo: 'preventivo' },
  nc_abiertas: { nombre: 'No conformidades abiertas', en: '', corte: true, ...calidad },
  nc_con_fecha: { nombre: 'No conformidades con la fecha en el periodo', en: '', ...calidad },
  nc_a_tiempo: { nombre: 'No conformidades cerradas a tiempo', en: '', ...calidad },
  acciones_comprobadas: { nombre: 'Acciones hechas y comprobadas', en: '', solo_todo: true, ...calidad },
  acciones_eficaces: { nombre: 'Acciones que han funcionado', en: '', solo_todo: true, ...calidad },
  articulos_contados: { nombre: 'Artículos contados', en: '', ...almacen },
  articulos_que_cuadran: { nombre: 'Artículos contados que cuadran', en: '', ...almacen },
} as const satisfies Record<string, Cifra>;

export type ClaveCifra = keyof typeof CIFRAS;
export const cifra = (k: ClaveCifra): Cifra => CIFRAS[k];

/** Lo que vale una cifra. `cobertura`: de cuántos casos hay dato y cuántos tendrían que tenerlo. */
export interface ValorCifra {
  valor: number;
  cobertura?: { con: number; de: number };
}
export type Valores = Readonly<Record<ClaveCifra, ValorCifra>>;

/** La cuenta de los indicadores del programa, para partir de ella. Una prueba comprueba que dan lo mismo. */
export const DEL_PROGRAMA: Readonly<Record<string, { formula: string; porcentaje?: true }>> = {
  mtbf: { formula: 'horas_uso / averias' },
  mttr: { formula: 'horas_parada / averias_con_parada' },
  disponibilidad: { formula: 'horas_uso / (horas_uso + horas_parada)', porcentaje: true },
  tasa_fallos: { formula: 'averias * 1000 / horas_uso' },
  plazo_averias: { formula: 'averias_a_tiempo / averias_con_plazo', porcentaje: true },
  pendientes: { formula: 'ordenes_pendientes' },
  carga_pendiente: { formula: 'horas_pendientes' },
  preventivo: { formula: 'horas_preventivo / horas_trabajo', porcentaje: true },
  cumplimiento: { formula: 'preventivas_a_tiempo / preventivas', porcentaje: true },
  coste: { formula: 'coste' },
  coste_hora: { formula: 'coste / horas_uso' },
  nc_abiertas: { formula: 'nc_abiertas' },
  nc_a_tiempo: { formula: 'nc_a_tiempo / nc_con_fecha', porcentaje: true },
  acciones_eficaces: { formula: 'acciones_eficaces / acciones_comprobadas', porcentaje: true },
  exactitud_almacen: { formula: 'articulos_que_cuadran / articulos_contados', porcentaje: true },
};
