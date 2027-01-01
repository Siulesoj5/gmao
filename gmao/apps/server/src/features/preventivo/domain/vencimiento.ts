import { fail } from '../../../shared/errors.ts';
import { isoDate, oneOf, optionalInteger, optionalNumber, optionalText, text } from '../../../shared/http.ts';

/**
 * Cuándo toca un plan de mantenimiento preventivo predeterminado o sistemático (UNE-EN 13306:2018, 7.3). Por
 * calendario: cada N días o cada N meses desde la última vez (las inspecciones obligatorias se cuentan en meses, como
 * en sus reglamentos). Por uso: cada N horas de funcionamiento de la máquina desde la última vez. Más adelante habrá
 * otro tipo, por vida consumida. El preventivo basado en la condición y el predictivo
 * están en `condicion.ts`.
 */

export const FRECUENCIAS = ['dias', 'meses', 'horas'] as const;
export type Frecuencia = (typeof FRECUENCIAS)[number];

export interface PlanVencimiento {
  frecuencia_tipo: Frecuencia;
  frecuencia_valor: number;
  /** AAAA-MM-DD */
  ultima_fecha: string;
  ultimas_horas: number;
  /** En uno por calendario, también cada estas horas de uso: toca con lo que llegue antes. */
  cada_horas?: number | null;
  /** Cuenta desde la fecha que tocaba, no desde el día en que se hizo. */
  fija?: 0 | 1;
  /** El día del mes de uno de fecha fija. */
  dia_mes?: number | null;
  /** Días antes de que toque en que se crea la orden. */
  antelacion_dias?: number;
  /** Días después de que toque en que todavía vale hacerlo. */
  margen_dias?: number;
  /** Se ha aplazado a este día, que manda hasta que se haga. */
  aplazado_a?: string | null;
  /** Lo que queda para que toque por su contador de kilómetros, ciclos o piezas. Null si no lleva ninguno. */
  falta_contador?: number | null;
}

/** Las columnas de un plan `p` que hacen falta para saber cuándo toca. */
export const COLUMNAS_VENCIMIENTO = `p.frecuencia_tipo, p.frecuencia_valor, p.ultima_fecha, p.ultimas_horas, p.cada_horas,
  p.fija, p.dia_mes, p.antelacion_dias, p.margen_dias, p.aplazado_a,
  (SELECT ROUND(k.ultimo + k.cada - ct.valor, 2) FROM plan_contadores k JOIN contadores ct ON ct.id = k.contador_id
    WHERE k.plan_id = p.id AND k.aprobado IS NOT NULL AND ct.activo_id = p.activo_id) AS falta_contador`;

/** Lo que trabaja al día la máquina de un plan `p`, de media en 90 días. Solo si el plan va por horas de uso. */
export const COLUMNA_HORAS_DIA = `CASE WHEN p.frecuencia_tipo = 'horas' OR p.cada_horas IS NOT NULL THEN
    (SELECT SUM(u.horas) / MAX(7, MIN(90, julianday('now') - julianday(MIN(u.fecha)))) FROM usos u
      WHERE u.activo_id = p.activo_id AND u.fecha >= date('now', '-90 days')) END AS horas_dia`;

export const ORIGENES = ['', 'fabricante', 'norma', 'experiencia', 'analisis', 'contrato'] as const;

/** Suma días a una fecha AAAA-MM-DD (en UTC, para que no influya el horario de verano). */
export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + Math.round(dias));
  return d.toISOString().slice(0, 10);
}

/**
 * Suma meses de calendario a una fecha AAAA-MM-DD. Si el día no existe en el mes de llegada, se queda en el último
 * día de ese mes (31 de enero + 1 mes = 28 de febrero, o 29 en año bisiesto). `dia` es el día que se busca, si no es el
 * de la fecha: así, un plan del día 31 vuelve al 31 después de febrero.
 */
export function sumarMeses(fecha: string, meses: number, dia?: number | null): string {
  const [a, m, d] = fecha.split('-').map(Number) as [number, number, number];
  const total = a * 12 + (m - 1) + Math.round(meses);
  const anio = Math.floor(total / 12);
  const mes = total - anio * 12;
  const ultimo = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
  return `${String(anio).padStart(4, '0')}-${String(mes + 1).padStart(2, '0')}-${String(Math.min(dia ?? d, ultimo)).padStart(2, '0')}`;
}

/** La fecha que toca por calendario después de `desde`. */
const siguiente = (p: PlanVencimiento, desde: string): string =>
  p.frecuencia_tipo === 'dias'
    ? sumarDias(desde, p.frecuencia_valor)
    : sumarMeses(desde, p.frecuencia_valor, p.fija ? p.dia_mes : null);

/**
 * La próxima vez que toca: una fecha (por calendario), unas horas de uso de la máquina (por uso) o las dos, y entonces
 * vale lo que llegue antes. Si se ha aplazado, el día al que se aplazó.
 */
export function proxima(p: PlanVencimiento): { fecha: string | null; horas: number | null } {
  if (p.aplazado_a) return { fecha: p.aplazado_a, horas: null };
  if (p.frecuencia_tipo === 'horas') return { fecha: null, horas: p.ultimas_horas + p.frecuencia_valor };
  return { fecha: siguiente(p, p.ultima_fecha), horas: p.cada_horas ? p.ultimas_horas + p.cada_horas : null };
}

/**
 * «Saltar esta vez»: se da por hecha la próxima vez sin hacerla, así el plan vuelve a tocar un periodo después.
 * La última vez pasa a ser la próxima que tocaba (la fecha o las horas); el resto del plan no cambia. Si también va por
 * horas, esas cuentan desde las que lleva la máquina.
 */
export function saltarVez(
  p: PlanVencimiento,
  horasUso = p.ultimas_horas,
): Pick<PlanVencimiento, 'ultima_fecha' | 'ultimas_horas'> {
  if (p.frecuencia_tipo === 'horas')
    return { ultima_fecha: p.ultima_fecha, ultimas_horas: p.ultimas_horas + p.frecuencia_valor };
  return { ultima_fecha: siguiente(p, p.ultima_fecha), ultimas_horas: p.cada_horas ? horasUso : p.ultimas_horas };
}

/**
 * Desde qué fecha cuenta el plan después de hacerlo el día `hecha`. Lo normal es desde ese día. En uno de fecha fija,
 * desde la que tocaba; si se hizo tan tarde que ya habían pasado más, valen todas por una y se cuenta desde la última.
 */
export function cuentaDesde(p: PlanVencimiento, hecha: string): string {
  if (!p.fija || p.frecuencia_tipo === 'horas') return hecha;
  let desde = siguiente(p, p.ultima_fecha);
  for (let sig = siguiente(p, desde); sig <= hecha; sig = siguiente(p, desde)) desde = sig;
  return desde;
}

/**
 * En uno de fecha fija hecho tarde, los días que también tocaban y que valen por la misma vez: los que hay entre la
 * última vez y la que se da por hecha.
 */
export function perdidas(p: PlanVencimiento, hecha: string): string[] {
  if (!p.fija || p.frecuencia_tipo === 'horas') return [];
  const hasta = cuentaDesde(p, hecha);
  const dias: string[] = [];
  for (let d = siguiente(p, p.ultima_fecha); d < hasta; d = siguiente(p, d)) dias.push(d);
  return dias;
}

/** ¿Ha llegado su contador? Aplazado, manda el día al que se aplazó. */
const porContador = (p: PlanVencimiento): boolean =>
  !p.aplazado_a && typeof p.falta_contador === 'number' && p.falta_contador <= 0;

/** ¿Toca ya? `hoy` en AAAA-MM-DD; `horasUso`, el contador actual de la máquina. */
export function vencido(p: PlanVencimiento, horasUso: number, hoy: string): boolean {
  const n = proxima(p);
  return (n.fecha !== null && hoy >= n.fecha) || (n.horas !== null && horasUso >= n.horas) || porContador(p);
}

/** ¿Hay que crear ya la orden? Cuando toca o, si se pide con antelación, esos días antes de la fecha. */
export function hayQueEmitir(p: PlanVencimiento, horasUso: number, hoy: string): boolean {
  const { fecha } = proxima(p);
  return vencido(p, horasUso, hoy) || (fecha !== null && hoy >= sumarDias(fecha, -(p.antelacion_dias ?? 0)));
}

/** El día que tocaba y el último en que vale hacerlo. Por horas, el día en que se llega a ellas: `hoy`. */
export function plazoDe(p: PlanVencimiento, horasUso: number, hoy: string): { toca: string; limite: string } {
  const n = proxima(p);
  const porUso = (n.horas !== null && horasUso >= n.horas) || porContador(p);
  const toca = (porUso && (n.fecha === null || hoy < n.fecha)) || n.fecha === null ? hoy : n.fecha;
  return { toca, limite: sumarDias(toca, p.margen_dias ?? 0) };
}

/**
 * Qué día llegará la máquina a unas horas, al ritmo de los últimos meses (`horasDia`). Es una estimación: no crea órdenes.
 * Null si la máquina no se está usando o queda demasiado lejos.
 */
export function diaDeHoras(horas: number, horasUso: number, horasDia: number, hoy: string): string | null {
  if (horas <= horasUso) return hoy;
  const dias = horasDia > 0 ? Math.ceil((horas - horasUso) / horasDia) : Infinity;
  return dias <= 3650 ? sumarDias(hoy, dias) : null;
}

/** Cómo salen las órdenes de un plan. Sin decirlo, como diga la organización. */
export const EMISIONES = ['automatica', 'propuesta'] as const;

/** Lo que afina cuándo toca y por qué se hace. Lo que no viene se queda sin definir, para no cambiarlo. */
function camposCuando(b: Record<string, unknown>, tipo: Frecuencia) {
  const si = <T>(clave: string, leer: () => T): T | undefined => (b[clave] === undefined ? undefined : leer());
  const porHoras = tipo === 'horas';
  return {
    cada_horas: porHoras ? null : si('cada_horas', () => optionalNumber(b.cada_horas, 'Horas de uso', 1, 100_000)),
    fija: porHoras ? (0 as const) : si('fija', () => (b.fija ? (1 as const) : (0 as const))),
    antelacion_dias: si('antelacion_dias', () => optionalInteger(b.antelacion_dias, 'Antelación', 0, 180) ?? 0),
    margen_dias: si('margen_dias', () => optionalInteger(b.margen_dias, 'Margen', 0, 180) ?? 0),
    emision: si('emision', () => (b.emision === null ? null : oneOf(b.emision, EMISIONES, 'Cómo salen sus órdenes'))),
    origen: si('origen', () => oneOf(b.origen, ORIGENES, 'De dónde sale')),
    evita: si('evita', () => optionalText(b.evita, 300)),
  };
}

export const camposPlan = (b: Record<string, unknown>) => {
  const frecuencia_tipo = oneOf(b.frecuencia_tipo, FRECUENCIAS, 'Tipo de frecuencia');
  const max = frecuencia_tipo === 'dias' ? 3650 : frecuencia_tipo === 'meses' ? 240 : 100_000;
  return {
    titulo: text(b.titulo, 'el título', 160),
    instrucciones: optionalText(b.instrucciones, 4000),
    frecuencia_tipo,
    frecuencia_valor: optionalInteger(b.frecuencia_valor, 'Frecuencia', 1, max) ?? fail(400, 'Falta la frecuencia'),
    ...camposCuando(b, frecuencia_tipo),
    ultima_fecha: b.ultima_fecha === undefined ? null : (isoDate(b.ultima_fecha) ?? fail(400, 'Fecha no válida')),
    ultimas_horas: optionalNumber(b.ultimas_horas, 'Horas de la última vez', 0, 1_000_000),
    activo: b.activo === undefined ? true : Boolean(b.activo),
  };
};
