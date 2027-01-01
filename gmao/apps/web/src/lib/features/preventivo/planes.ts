/**
 * Cómo se ordenan y se dibujan los planes del preventivo sistemático (UNE-EN 13306:2018, 7.3): grupos por vencimiento
 * para la lista y meses del año para el plan anual. Las fechas van en AAAA-MM-DD y se cuentan en UTC, igual que en el
 * servidor (`apps/server/src/features/preventivo/domain/vencimiento.ts`).
 */

import type { Respuesta } from '#lib/api/client.ts';
import { MESES } from '#lib/ui/selector-fecha.ts';

export interface PlanFechas {
  activo: boolean | number;
  frecuencia_tipo: 'dias' | 'meses' | 'horas';
  frecuencia_valor: number;
  proxima_fecha: string | null;
  vencido: boolean;
  hechas?: readonly string[];
}

export type GrupoVencimiento = 'vencidos' | 'semana' | 'mes' | 'adelante' | 'sin_uso';

export const GRUPOS_VENCIMIENTO: readonly { clave: GrupoVencimiento; nombre: string; tono: string }[] = [
  { clave: 'vencidos', nombre: 'Vencidos', tono: 'alerta' },
  { clave: 'semana', nombre: 'Esta semana', tono: 'aviso' },
  { clave: 'mes', nombre: 'Próximas 4 semanas', tono: '' },
  { clave: 'adelante', nombre: 'Más adelante', tono: 'gris' },
  { clave: 'sin_uso', nombre: 'Sin usar', tono: 'gris' },
];

const DIA = 86_400_000;

/** Días de `hoy` a `fecha`: negativo si ya pasó. */
export function diasHasta(fecha: string, hoy: string): number {
  return Math.round((Date.parse(`${fecha}T00:00:00Z`) - Date.parse(`${hoy}T00:00:00Z`)) / DIA);
}

/** «hoy», «en 3 d», «hace 9 d». */
export function relativo(fecha: string, hoy: string): string {
  const d = diasHasta(fecha, hoy);
  return d === 0 ? 'hoy' : d > 0 ? `en ${d} d` : `hace ${-d} d`;
}

/**
 * En qué grupo va un plan: vencido, en los próximos 7 días, en los próximos 28 o más adelante. Los de uso (cada N
 * horas) no tienen fecha: van a «Vencidos» si ya tocan y, si no, a «Más adelante».
 */
export function grupoDe(p: PlanFechas, hoy: string): GrupoVencimiento {
  if (!p.activo) return 'sin_uso';
  if (p.vencido) return 'vencidos';
  if (!p.proxima_fecha) return 'adelante';
  const d = diasHasta(p.proxima_fecha, hoy);
  return d < 0 ? 'vencidos' : d <= 7 ? 'semana' : d <= 28 ? 'mes' : 'adelante';
}

/** Los planes en grupos por vencimiento, en el orden de los grupos y sin los vacíos; dentro, por la próxima fecha. */
export function porVencimiento<T extends PlanFechas>(lista: readonly T[], hoy: string) {
  return GRUPOS_VENCIMIENTO.map((g) => ({
    ...g,
    planes: lista
      .filter((p) => grupoDe(p, hoy) === g.clave)
      .sort((x, y) => (x.proxima_fecha ?? '9999').localeCompare(y.proxima_fecha ?? '9999')),
  })).filter((g) => g.planes.length > 0);
}

/** Los planes agrupados por máquina, en el orden en que llegan (el servidor los da por código de máquina). */
export function porMaquina<T extends { activo_id: number }>(lista: readonly T[]): T[][] {
  const grupos = new Map<number, T[]>();
  for (const p of lista) grupos.set(p.activo_id, [...(grupos.get(p.activo_id) ?? []), p]);
  return [...grupos.values()];
}

function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Meses de calendario; si el día no existe en el mes de llegada, el último día de ese mes (31 ene + 1 = 28 feb). */
function sumarMeses(fecha: string, meses: number): string {
  const [a, m, d] = fecha.split('-').map(Number) as [number, number, number];
  const total = a * 12 + (m - 1) + meses;
  const anio = Math.floor(total / 12);
  const mes = total - anio * 12;
  const ultimo = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
  return `${anio}-${String(mes + 1).padStart(2, '0')}-${String(Math.min(d, ultimo)).padStart(2, '0')}`;
}

export interface MesPlan {
  hechas: number;
  previstas: number;
  vencida: boolean;
}

/**
 * Los doce meses de `anio` para un plan: cuántas veces se hizo (por las órdenes terminadas), cuántas está previsto
 * hacerlo de hoy en adelante y si tiene una vencida sin hacer. Las previstas se proyectan desde la próxima fecha
 * sumando la frecuencia; desde la próxima, no desde cada una de las previstas, por eso un plan mensual del día 31 cae
 * el 28 de febrero y vuelve al 31 en marzo. Los planes por horas de uso no tienen fecha y solo enseñan las hechas.
 */
export function mesesDelAnio(p: PlanFechas, anio: number, hoy: string): MesPlan[] {
  const meses = Array.from({ length: 12 }, () => ({ hechas: 0, previstas: 0, vencida: false }));
  const delAnio = (f: string) => (Number(f.slice(0, 4)) === anio ? Number(f.slice(5, 7)) - 1 : -1);
  for (const f of p.hechas ?? []) {
    const m = delAnio(f);
    if (m >= 0) meses[m]!.hechas++;
  }
  if (!p.activo || !p.proxima_fecha || p.frecuencia_tipo === 'horas' || p.frecuencia_valor < 1) return meses;
  const inicio = p.proxima_fecha;
  if (inicio < hoy) {
    const m = delAnio(inicio);
    if (m >= 0) meses[m]!.vencida = true;
  }
  const fin = `${anio}-12-31`;
  for (let n = 0; n < 1000; n++) {
    const f =
      p.frecuencia_tipo === 'dias'
        ? sumarDias(inicio, n * p.frecuencia_valor)
        : sumarMeses(inicio, n * p.frecuencia_valor);
    if (f > fin) break;
    if (f < hoy) continue;
    const m = delAnio(f);
    if (m >= 0) meses[m]!.previstas++;
  }
  return meses;
}

/** De dónde sale que haya que hacerlo. */
export const ORIGENES = {
  '': 'Sin decir',
  fabricante: 'Lo pide el fabricante',
  norma: 'Lo pide una norma',
  experiencia: 'La experiencia del taller',
  analisis: 'Un análisis de averías',
  contrato: 'Un contrato',
} as const;

/** El plan tal como está, como lo pide el servidor para guardarlo. */
/** Cómo salen las órdenes de un plan. */
export const EMISIONES = {
  '': 'Como diga la organización',
  automatica: 'Se manda sola cuando toca',
  propuesta: 'Se propone y alguien la acepta',
} as const;

export const cuerpoDe = (p: Respuesta<'/api/planes'>[number]) => ({
  titulo: p.titulo,
  instrucciones: p.instrucciones,
  especialidad: p.especialidad,
  emision: p.emision,
  frecuencia_tipo: p.frecuencia_tipo,
  frecuencia_valor: p.frecuencia_valor,
  activo: Boolean(p.activo),
  gama_id: p.gama_id,
  proveedor_id: p.proveedor_id,
  tipo_inspeccion: p.tipo_inspeccion,
});

/** De las órdenes del plan con fecha, cuántas se hicieron dentro de plazo. Las que están abiertas no cuentan todavía. */
export function aTiempo(ordenes: readonly { estado: string; hecha: string | null; limite: string | null }[]): {
  total: number;
  bien: number;
} {
  const hechas = ordenes.filter((o) => ['terminada', 'cerrada'].includes(o.estado) && o.hecha && o.limite);
  return { total: hechas.length, bien: hechas.filter((o) => o.hecha! <= o.limite!).length };
}

/** «cada 7 días», «cada mes», «cada 3 meses», «cada 500 h de uso». */
export function frecuenciaTexto(
  p: Pick<PlanFechas, 'frecuencia_tipo' | 'frecuencia_valor'> & { cada_horas?: number | null },
): string {
  if (p.cada_horas && p.frecuencia_tipo !== 'horas') {
    const horas = new Intl.NumberFormat('es-ES').format(p.cada_horas);
    return `${frecuenciaTexto({ ...p, cada_horas: null })} o ${horas} h`;
  }
  const v = p.frecuencia_valor;
  const n = new Intl.NumberFormat('es-ES').format(v);
  if (p.frecuencia_tipo === 'dias') return v === 1 ? 'cada día' : `cada ${n} días`;
  if (p.frecuencia_tipo === 'meses') return v === 1 ? 'cada mes' : v === 12 ? 'cada año' : `cada ${n} meses`;
  return `cada ${n} h de uso`;
}

/** «2027-01» en palabras: «Enero de 2027», o «ene» en corto. */
export function nombreMes(mes: string, corto = false): string {
  const [anio, m] = mes.split('-');
  const nombre = MESES[Number(m) - 1] ?? mes;
  return corto ? nombre.slice(0, 3).toLowerCase() : `${nombre[0]!.toUpperCase()}${nombre.slice(1)} de ${anio}`;
}
