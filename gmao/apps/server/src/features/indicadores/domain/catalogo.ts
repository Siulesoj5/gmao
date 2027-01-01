import type { Permiso } from '../../usuarios/domain/roles.ts';
import { type ClaveCifra, cifra, type Valores } from './cifras.ts';
import { calcular, type Nodo } from './formula.ts';

/**
 * El catálogo de indicadores: qué mide cada uno, con qué cuenta y qué deja fuera. Los cálculos están en
 * infra/medir.ts y pasan por `resultado`, para que en todas las pantallas salga lo mismo.
 *
 * Si cambia lo que significa un indicador, se sube su `version`: los meses cerrados guardan con cuál se calcularon.
 */

export const SENTIDOS = ['sube', 'baja', 'sin'] as const;
export type Sentido = (typeof SENTIDOS)[number];
/** Para quién es sobre todo: el día a día del taller, quien organiza el mantenimiento o la dirección. */
export const NIVELES = ['operativo', 'tactico', 'estrategico'] as const;
export type Nivel = (typeof NIVELES)[number];
export interface Definicion {
  codigo: string;
  version: number;
  nombre: string;
  familia: 'Fiabilidad' | 'Trabajo' | 'Preventivo' | 'Costes' | 'Calidad' | 'Almacén' | 'Propios';
  nivel: Nivel;
  unidad: string;
  /** Hacia dónde mejora. `sin`: solo se sigue. */
  sentido: Sentido;
  /** `periodo`: lo que pasa entre dos fechas. `corte`: lo que hay el último día; no se suma de un mes a otro. */
  cuenta: 'periodo' | 'corte';
  formula: string;
  fuera: string;
  /** Por qué puede no salir. */
  sin_datos: string;
  norma: string;
  decimales: number;
  /** ¿Tiene sentido ponerle un objetivo? Lo que crece con los días del periodo, no. */
  con_objetivo: boolean;
  /** ¿Se puede ver de una sola máquina? */
  por_maquina: boolean;
  permiso: Permiso;
  modulo: string | null;
  /** Solo los propios: su cuenta y las cifras que usan o han usado, que dicen quién los puede ver. */
  propia?: { arbol: Nodo; porcentaje: boolean; cifras: readonly ClaveCifra[]; responsable: string | null };
}

type Comun =
  'nivel' | 'version' | 'cuenta' | 'norma' | 'con_objetivo' | 'por_maquina' | 'permiso' | 'modulo' | 'decimales';
const base: Pick<Definicion, Comun> = {
  ...{ nivel: 'tactico', version: 1, cuenta: 'periodo', norma: '', con_objetivo: true, por_maquina: true },
  ...{ permiso: 'indicadores.ver', modulo: null, decimales: 1 },
};

export const CATALOGO: readonly Definicion[] = [
  {
    ...base,
    ...{ codigo: 'mtbf', nombre: 'Tiempo medio entre fallos (MTBF)', familia: 'Fiabilidad', unidad: 'h' },
    sentido: 'sube',
    formula: 'Horas de uso registradas ÷ averías terminadas',
    fuera: 'Las órdenes que siguen a otra avería no cuentan como avería nueva',
    sin_datos: 'No ha habido averías terminadas o no hay horas de uso',
    norma: 'UNE-EN 13306:2018',
  },
  {
    ...base,
    ...{ codigo: 'mttr', nombre: 'Tiempo medio de reparación (MTTR)', familia: 'Fiabilidad', unidad: 'h' },
    ...{ sentido: 'baja', decimales: 2 },
    formula: 'Horas de parada ÷ averías terminadas que dicen cuánto estuvo parada la máquina',
    fuera: 'Las averías sin horas de parada apuntadas: no se toman como cero',
    sin_datos: 'Ninguna avería terminada dice cuánto estuvo parada la máquina',
    norma: 'UNE-EN 13306:2018',
  },
  {
    ...base,
    ...{ codigo: 'parada_mediana', nombre: 'Parada de una avería normal', familia: 'Fiabilidad', unidad: 'h' },
    ...{ sentido: 'baja', decimales: 2 },
    formula: 'La parada que queda en medio al ordenarlas de menor a mayor (mediana)',
    fuera: 'Las averías sin horas de parada apuntadas',
    sin_datos: 'Ninguna avería terminada dice cuánto estuvo parada la máquina',
  },
  {
    ...base,
    ...{ codigo: 'disponibilidad', nivel: 'estrategico', nombre: 'Disponibilidad', familia: 'Fiabilidad', unidad: '%' },
    ...{ sentido: 'sube', decimales: 2 },
    formula: 'Horas de uso ÷ (horas de uso + horas de parada por avería)',
    fuera: 'Las paradas por preventivo y el tiempo en que la máquina no hacía falta',
    sin_datos: 'No hay horas de uso ni de parada',
    norma: 'UNE-EN 13306:2018',
  },
  {
    ...base,
    ...{ codigo: 'tasa_fallos', nombre: 'Averías por cada 1.000 horas', familia: 'Fiabilidad', unidad: '' },
    ...{ sentido: 'baja', decimales: 2 },
    formula: 'Averías terminadas × 1.000 ÷ horas de uso registradas',
    fuera: 'Las órdenes que siguen a otra avería',
    sin_datos: 'No hay horas de uso',
  },
  {
    ...base,
    ...{
      codigo: 'plazo_averias',
      nivel: 'operativo',
      nombre: 'Averías resueltas a tiempo',
      familia: 'Trabajo',
      unidad: '%',
    },
    sentido: 'sube',
    formula: 'Averías resueltas antes de su plazo ÷ averías cuyo plazo acababa en el periodo',
    fuera: 'Las canceladas y las que no tienen plazo',
    sin_datos: 'No acababa el plazo de ninguna avería',
  },
  {
    ...base,
    ...{ codigo: 'pendientes', nivel: 'operativo', nombre: 'Órdenes sin terminar', familia: 'Trabajo', unidad: '' },
    ...{ sentido: 'baja', cuenta: 'corte', decimales: 0 },
    formula: 'Órdenes creadas que el último día seguían sin terminar',
    fuera: 'Las canceladas',
    sin_datos: '',
  },
  {
    ...base,
    ...{ codigo: 'carga_pendiente', nivel: 'operativo', nombre: 'Trabajo pendiente', familia: 'Trabajo', unidad: 'h' },
    ...{ sentido: 'baja', cuenta: 'corte' },
    formula: 'Suma de las horas previstas de las órdenes sin terminar',
    fuera: 'Las órdenes sin horas previstas: se dice cuántas son',
    sin_datos: 'Ninguna orden sin terminar tiene horas previstas',
  },
  {
    ...base,
    ...{ codigo: 'preventivo', nombre: 'Preventivo sobre el total', familia: 'Preventivo', unidad: '%' },
    sentido: 'sube',
    formula: 'Horas de trabajo en preventivo ÷ horas de trabajo de todas las órdenes terminadas',
    fuera: 'Las órdenes sin horas de trabajo apuntadas',
    sin_datos: 'Las órdenes terminadas no tienen horas de trabajo',
    norma: 'UNE-EN 15341:2019+A1:2022',
  },
  {
    ...base,
    ...{ codigo: 'cumplimiento', nombre: 'Preventivo hecho a tiempo', familia: 'Preventivo', unidad: '%' },
    sentido: 'sube',
    formula: 'Preventivas hechas antes de su último día ÷ las que había que hacer en el periodo',
    fuera: 'Nada: las canceladas cuentan como no hechas',
    sin_datos: 'No había que hacer ninguna',
    modulo: 'preventivo',
  },
  {
    ...base,
    ...{ codigo: 'coste', nivel: 'estrategico', nombre: 'Coste de las órdenes', familia: 'Costes', unidad: '€' },
    ...{ sentido: 'sin', con_objetivo: false, decimales: 2, permiso: 'costes.ver' },
    formula: 'Mano de obra + materiales + servicios de las órdenes terminadas',
    fuera: 'Los gastos sin orden y las cuotas, que están en Costes',
    sin_datos: '',
  },
  {
    ...base,
    ...{
      codigo: 'coste_hora',
      nivel: 'estrategico',
      nombre: 'Coste por hora de uso',
      familia: 'Costes',
      unidad: '€/h',
    },
    ...{ sentido: 'baja', decimales: 2, permiso: 'costes.ver' },
    formula: 'Coste de las órdenes terminadas ÷ horas de uso registradas',
    fuera: 'Los gastos sin orden y las cuotas',
    sin_datos: 'No hay horas de uso',
  },
  {
    ...base,
    ...{ codigo: 'nc_abiertas', nombre: 'No conformidades abiertas', familia: 'Calidad', unidad: '' },
    ...{ sentido: 'baja', cuenta: 'corte', decimales: 0, permiso: 'ordenes.ver_todas', modulo: 'mejora' },
    formula: 'No conformidades que el último día seguían abiertas',
    fuera: 'Las repetidas',
    sin_datos: '',
  },
  {
    ...base,
    ...{ codigo: 'nc_a_tiempo', nombre: 'No conformidades cerradas a tiempo', familia: 'Calidad', unidad: '%' },
    ...{ sentido: 'sube', permiso: 'ordenes.ver_todas', modulo: 'mejora' },
    formula: 'Cerradas antes de su fecha ÷ las que tenían la fecha en el periodo',
    fuera: 'Las repetidas y las que no tienen fecha',
    sin_datos: 'Ninguna tenía la fecha en el periodo',
  },
  {
    ...base,
    ...{ codigo: 'acciones_eficaces', nombre: 'Acciones que han funcionado', familia: 'Calidad', unidad: '%' },
    ...{ sentido: 'sube', por_maquina: false, permiso: 'ordenes.ver_todas', modulo: 'mejora' },
    formula: 'Acciones que han funcionado ÷ acciones hechas y comprobadas',
    fuera: 'Las hechas que nadie ha comprobado todavía: se dice cuántas son',
    sin_datos: 'No hay acciones comprobadas',
  },
  {
    ...base,
    ...{ codigo: 'exactitud_almacen', nombre: 'Existencias que cuadran', familia: 'Almacén', unidad: '%' },
    ...{ sentido: 'sube', por_maquina: false, permiso: 'almacen.ver', modulo: 'almacen' },
    formula: 'Artículos contados que coincidían con el programa ÷ artículos contados',
    fuera: 'Lo que falta por contar',
    sin_datos: 'No se ha contado nada',
  },
];

export const definicion = (codigo: string): Definicion | undefined => CATALOGO.find((d) => d.codigo === codigo);

export type Estado = 'valido' | 'parcial' | 'no_evaluable';
export interface Medida {
  numerador: number;
  /** Null: no es un cociente, vale el numerador. */
  denominador: number | null;
  por?: number;
  /** De cuántos casos hay dato y cuántos tendrían que tenerlo. */
  cobertura?: { con: number; de: number };
  componentes: { nombre: string; valor: number }[];
}
export interface Resultado {
  valor: number | null;
  estado: Estado;
  nota: string;
  componentes: Medida['componentes'];
}

/** Sin datos no es cero: no se puede calcular. Si falta parte, se calcula y se dice. */
export function resultado(d: Definicion, m: Medida): Resultado {
  const { componentes, cobertura } = m;
  const nada = cobertura && cobertura.de > 0 && cobertura.con === 0;
  if (m.denominador === 0 || nada) return { valor: null, estado: 'no_evaluable', nota: d.sin_datos, componentes };
  const bruto = m.denominador === null ? m.numerador : (m.numerador * (m.por ?? 1)) / m.denominador;
  const valor = Math.round(bruto * 10 ** d.decimales) / 10 ** d.decimales;
  const falta = cobertura ? cobertura.de - cobertura.con : 0;
  return {
    ...{ valor, componentes, estado: falta ? 'parcial' : 'valido' },
    nota: falta ? `${falta === 1 ? 'Falta el dato de 1' : `Faltan los datos de ${falta}`} de ${cobertura!.de}` : '',
  };
}

/** Lo mismo para uno propio. Si falta parte de una cifra, se calcula con lo que hay y se dice cuál. */
export function resultadoPropio(d: Definicion, propia: NonNullable<Definicion['propia']>, v: Valores): Resultado {
  const { cifras, arbol, porcentaje } = propia;
  const componentes = cifras.map((k) => ({ nombre: cifra(k).nombre, valor: Math.round(v[k].valor * 100) / 100 }));
  const faltan = cifras.flatMap((k) => {
    const c = v[k].cobertura;
    const n = c ? c.de - c.con : 0;
    return n > 0
      ? [`${cifra(k).nombre}, ${n === 1 ? 'falta el dato de 1' : `faltan los datos de ${n}`} de ${c!.de}`]
      : [];
  });
  const bruto = calcular(arbol, v);
  if (bruto === null)
    return { valor: null, estado: 'no_evaluable', nota: faltan.join('; ') || d.sin_datos, componentes };
  const valor = Math.round(bruto * (porcentaje ? 100 : 1) * 10 ** d.decimales) / 10 ** d.decimales;
  return { valor, estado: faltan.length ? 'parcial' : 'valido', nota: faltan.join('; '), componentes };
}

export type Cumple = 'bien' | 'aviso' | 'mal';
/** Un objetivo. Con `hasta`, estar entre la meta y ese valor, los dos incluidos; el límite es entonces cuánto se puede salir. */
export interface Meta {
  meta: number;
  limite: number | null;
  hasta?: number | null;
}
/** Llegar a la meta es ir bien; pasar el límite, ir mal; entre los dos, un aviso. Sin límite no hay término medio. */
export function cumple(sentido: Sentido, valor: number | null, o: Meta | null): Cumple | null {
  if (valor === null || !o) return null;
  if (o.hasta != null) {
    const fuera = Math.max(o.meta - valor, valor - o.hasta);
    if (fuera <= 0) return 'bien';
    // Las restas de decimales dejan restos: 97,3 - 97 no da 0,3 justo.
    return o.limite !== null && fuera <= o.limite + 1e-9 ? 'aviso' : 'mal';
  }
  if (sentido === 'sin') return null;
  const llega = (x: number) => (sentido === 'sube' ? valor >= x : valor <= x);
  if (llega(o.meta)) return 'bien';
  return o.limite !== null && llega(o.limite) ? 'aviso' : 'mal';
}

/**
 * Qué se hace con la alerta de un indicador al cerrar un mes. Se abre tras `hacenFalta` meses seguidos lejos de su
 * objetivo y solo se cierra al volver a él: cerca del límite sigue abierta, para que no se abra y se cierre cada mes.
 * Un mes que no se puede calcular no cuenta ni a favor ni en contra.
 */
export function seguirAlerta(
  va: Cumple | null,
  lleva: { meses: number; avisada: boolean } | null,
  hacenFalta: number,
): { meses: number; avisar: boolean } | 'cerrar' | 'olvidar' | 'igual' {
  if (va === null) return 'igual';
  if (va === 'mal') {
    const meses = (lleva?.meses ?? 0) + 1;
    return { meses, avisar: !lleva?.avisada && meses >= hacenFalta };
  }
  if (!lleva) return 'igual';
  if (!lleva.avisada) return 'olvidar';
  return va === 'bien' ? 'cerrar' : 'igual';
}

/** El valor de en medio de una lista ordenada; con dos en medio, su media. Null si está vacía. */
export function percentil(ordenados: readonly number[], p: number): number | null {
  if (!ordenados.length) return null;
  // Interpolación lineal entre los dos más cercanos (Hyndman y Fan, 1996, tipo 7).
  const k = (ordenados.length - 1) * p;
  const i = Math.floor(k);
  const a = ordenados[i]!;
  return a + ((ordenados[i + 1] ?? a) - a) * (k - i);
}

export function mesAnterior(hoy: string): string {
  const d = new Date(Date.UTC(Number(hoy.slice(0, 4)), Number(hoy.slice(5, 7)) - 2, 1));
  return d.toISOString().slice(0, 7);
}
export function limitesDe(mes: string): { desde: string; hasta: string } {
  const fin = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0));
  return { desde: `${mes}-01`, hasta: fin.toISOString().slice(0, 10) };
}
