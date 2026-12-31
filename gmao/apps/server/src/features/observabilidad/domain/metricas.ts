import { fail } from '../../../shared/errors.ts';

/**
 * Observabilidad (ADR 0067): qué se mide, cuándo está bien y cuándo avisa. Reglas sin base de datos.
 *
 * Cada métrica tiene un umbral de aviso y otro crítico. En las de «mayor es peor» (errores, tiempos) se avisa al llegar
 * al umbral; en las de «menor es peor» (disponibilidad), al bajar de él.
 */
export type Sentido = 'mayor_peor' | 'menor_peor';
export interface DefinicionMetrica {
  nombre: string;
  unidad: string;
  sentido: Sentido;
  aviso: number;
  critico: number;
  /** Qué mide y de dónde sale. */
  explicacion: string;
}

export const METRICAS = {
  disponibilidad: {
    nombre: 'Disponibilidad',
    unidad: '%',
    sentido: 'menor_peor',
    aviso: 99.5,
    critico: 99,
    explicacion: 'Peticiones atendidas sin fallo del servidor (5xx) en las últimas 24 horas, medidas desde dentro.',
  },
  errores: {
    nombre: 'Fallos del servidor',
    unidad: '%',
    sentido: 'mayor_peor',
    aviso: 1,
    critico: 5,
    explicacion: 'Respuestas 5xx sobre el total en la última hora.',
  },
  latencia: {
    nombre: 'Tiempo medio de respuesta',
    unidad: 'ms',
    sentido: 'mayor_peor',
    aviso: 800,
    critico: 2000,
    explicacion: 'Media de lo que tarda el servidor en responder en la última hora.',
  },
  lentas: {
    nombre: 'Peticiones lentas',
    unidad: '%',
    sentido: 'mayor_peor',
    aviso: 5,
    critico: 20,
    explicacion: 'Peticiones que tardan más de un segundo, sobre el total de la última hora.',
  },
  base_datos: {
    nombre: 'Tamaño de la base de datos',
    unidad: 'MB',
    sentido: 'mayor_peor',
    // Cloudflare D1 admite 10 GB por base en el plan de pago y 500 MB en el gratuito
    // (https://developers.cloudflare.com/d1/platform/limits/). Con el gratuito, bajar a 400 y 475.
    aviso: 8000,
    critico: 9500,
    explicacion: 'Lo que ocupa la base de datos, según la propia base.',
  },
  tareas: {
    nombre: 'Tareas automáticas con error',
    unidad: 'ejecuciones',
    sentido: 'mayor_peor',
    aviso: 1,
    critico: 3,
    explicacion: 'Ejecuciones de las tareas programadas que acabaron en error en las últimas 24 horas.',
  },
  integraciones: {
    nombre: 'Eventos de integraciones con error',
    unidad: 'eventos',
    sentido: 'mayor_peor',
    aviso: 1,
    critico: 10,
    explicacion: 'Eventos recibidos de sistemas de fuera que acabaron en error en las últimas 24 horas.',
  },
  copias: {
    nombre: 'Horas desde la última copia buena',
    unidad: 'h',
    sentido: 'mayor_peor',
    aviso: 26,
    critico: 48,
    explicacion: 'Según lo que informa el programa de copias. Sin ningún informe, no hay datos.',
  },
  credenciales: {
    nombre: 'Credencial técnica más antigua',
    unidad: 'días',
    sentido: 'mayor_peor',
    aviso: 180,
    critico: 365,
    explicacion:
      'Días que lleva sin cambiarse la credencial vigente más antigua de una cuenta técnica. Los certificados del ' +
      'dominio los renueva Cloudflare y no se ven desde aquí.',
  },
} as const satisfies Record<string, DefinicionMetrica>;
export type Metrica = keyof typeof METRICAS;
export const NOMBRES_METRICAS = Object.keys(METRICAS) as Metrica[];
export const esMetrica = (m: string): m is Metrica => m in METRICAS;

export type Nivel = 'bien' | 'aviso' | 'critico' | 'sin_datos';

/** El nivel de un valor frente a sus umbrales. */
export function nivel(valor: number | null, u: { sentido: Sentido; aviso: number; critico: number }): Nivel {
  if (valor === null || !Number.isFinite(valor)) return 'sin_datos';
  const llega = (umbral: number) => (u.sentido === 'mayor_peor' ? valor >= umbral : valor < umbral);
  if (llega(u.critico)) return 'critico';
  if (llega(u.aviso)) return 'aviso';
  return 'bien';
}

/** Los umbrales tienen que tener sentido: el crítico, más allá del aviso. */
export function comprobarUmbrales(m: Metrica, aviso: number, critico: number): void {
  if (!Number.isFinite(aviso) || !Number.isFinite(critico) || aviso < 0 || critico < 0)
    fail(400, 'Los umbrales son números positivos');
  const d = METRICAS[m];
  if (d.unidad === '%' && (aviso > 100 || critico > 100)) fail(400, 'Un porcentaje no pasa de 100');
  if (d.sentido === 'mayor_peor' && critico < aviso) fail(400, 'El umbral crítico no puede ser menor que el de aviso');
  if (d.sentido === 'menor_peor' && critico > aviso) fail(400, 'El umbral crítico no puede ser mayor que el de aviso');
}

export interface Tramo {
  peticiones: number;
  errores: number;
  lentas: number;
  ms_total: number;
}

const redondear = (n: number, decimales = 2) => Math.round(n * 10 ** decimales) / 10 ** decimales;

/** De los contadores de un periodo: porcentaje sin fallo, de fallos y de lentas, y la media en ms. Sin peticiones, null. */
export function resumir(tramos: readonly Tramo[]): {
  peticiones: number;
  disponibilidad: number | null;
  errores: number | null;
  lentas: number | null;
  latencia: number | null;
} {
  const t = tramos.reduce(
    (a, x) => ({
      peticiones: a.peticiones + x.peticiones,
      errores: a.errores + x.errores,
      lentas: a.lentas + x.lentas,
      ms_total: a.ms_total + x.ms_total,
    }),
    { peticiones: 0, errores: 0, lentas: 0, ms_total: 0 },
  );
  if (!t.peticiones) return { peticiones: 0, disponibilidad: null, errores: null, lentas: null, latencia: null };
  return {
    peticiones: t.peticiones,
    disponibilidad: redondear(100 - (100 * t.errores) / t.peticiones, 3),
    errores: redondear((100 * t.errores) / t.peticiones),
    lentas: redondear((100 * t.lentas) / t.peticiones),
    latencia: Math.round(t.ms_total / t.peticiones),
  };
}

/** Más de esto es una petición lenta. */
export const MS_LENTA = 1000;
export const DIAS_METRICAS = 30;

/** La hora de un momento, en UTC y con el formato de las filas: «2026-12-31 19:00». */
export const horaDe = (d: Date): string => `${d.toISOString().slice(0, 13).replace('T', ' ')}:00`;

/** El grupo de una ruta registrada («/api/expedientes/:id» → «expedientes»). Rutas que no existen: «sin_ruta». */
export function grupoDe(ruta: string): string {
  const m = /^\/api\/(?:v\d+\/)?([a-z][a-z0-9-]{0,39})(?:\/|$)/.exec(ruta);
  if (!m || ruta.endsWith('*')) return 'sin_ruta';
  return m[1]!;
}

/** El texto de una alerta: solo la métrica, el valor y el umbral; nada de quién, ni de qué organización, ni secretos. */
export function textoAlerta(m: Metrica, n: 'aviso' | 'critico', valor: number, umbral: number): string {
  const d = METRICAS[m];
  const cifra = (x: number) => `${x.toLocaleString('es-ES')} ${d.unidad}`;
  const cuando = d.sentido === 'mayor_peor' ? 'desde' : 'por debajo de';
  return `${n === 'critico' ? 'Crítico' : 'Aviso'}: ${d.nombre.toLowerCase()} en ${cifra(valor)} (${n === 'critico' ? 'crítico' : 'aviso'} ${cuando} ${cifra(umbral)})`;
}
