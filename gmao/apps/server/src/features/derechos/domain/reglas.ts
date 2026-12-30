import { fail } from '../../../shared/errors.ts';
import { esModulo, type Modulo, MODULOS, NOMBRES_MODULOS, requiere } from '../../organizaciones/domain/herencia.ts';

/**
 * Derechos de uso y cuotas: qué módulos puede usar una organización, con qué modalidad y vigencia, y cuánto puede
 * crecer. Es independiente de los roles (quien tiene el permiso no opera un módulo sin derecho) y de la facturación.
 * Reglas sin base de datos.
 *
 * Sin ningún derecho puesto en la organización ni en las de arriba, no hay restricciones: así funciona una instalación
 * propia o de formación que no lleva licencias.
 */

/** Una versión del derecho de una organización, tal como se guarda. */
export interface FilaDerecho {
  id: number;
  organizacion_id: number;
  version: number;
  modalidad: string;
  /** La modalidad es de práctica (formación, demostración). */
  ficticia: number;
  modulos: string;
  desde: string;
  hasta: string | null;
  dias_gracia: number;
  estado: 'activo' | 'suspendido';
  efectivo_desde: string;
}

/**
 * Cómo está el derecho que vale hoy:
 * - sin_derecho: no hay ninguno puesto (no se restringe nada);
 * - vigente: dentro de su vigencia;
 * - gracia: ha pasado su fecha de fin, pero aún está en los días de gracia (se avisa y se sigue trabajando);
 * - caducado: pasada la gracia, solo lectura (se mira y se exporta, no se cambia; no se borra nada);
 * - por_empezar: aún no ha llegado su fecha de inicio (solo lectura);
 * - suspendido: suspendido a mano (solo lectura).
 */
export type EstadoDerecho = 'sin_derecho' | 'vigente' | 'gracia' | 'caducado' | 'por_empezar' | 'suspendido';

export interface DerechoEfectivo {
  estado: EstadoDerecho;
  modalidad: string | null;
  ficticia: boolean;
  /** Los módulos que se pueden usar, o null si todos. */
  modulos: Modulo[] | null;
  hasta: string | null;
  /** Último día de la gracia (si tiene fecha de fin). */
  fin_gracia: string | null;
  /** La organización en la que está puesto (la propia o una de arriba). */
  origen_id: number | null;
  version: number | null;
}

export const SIN_DERECHO: DerechoEfectivo = {
  estado: 'sin_derecho',
  modalidad: null,
  ficticia: false,
  modulos: null,
  hasta: null,
  fin_gracia: null,
  origen_id: null,
  version: null,
};

/** Suma días a una fecha AAAA-MM-DD (en UTC, sin horas). */
export function sumarDias(fecha: string, dias: number): string {
  return new Date(Date.parse(`${fecha}T00:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);
}

/** Lee la lista de módulos guardada ('*' = todos), quedándose con los que existen. */
export function leerModulos(texto: string): Modulo[] | null {
  if (texto.trim() === '*') return null;
  return texto
    .split(',')
    .map((m) => m.trim())
    .filter(esModulo);
}

/** La versión que vale hoy de las de una organización: la última cuya fecha de efecto ya ha llegado. */
export function versionVigente(filas: readonly FilaDerecho[], orgId: number, hoy: string): FilaDerecho | null {
  let mejor: FilaDerecho | null = null;
  for (const f of filas)
    if (f.organizacion_id === orgId && f.efectivo_desde <= hoy && (!mejor || f.version > mejor.version)) mejor = f;
  return mejor;
}

/**
 * El derecho que vale hoy en una organización: el suyo o, si no tiene, el de la más cercana por encima
 * (`cadenaIds[0]` es la propia).
 */
export function derechoEfectivo(
  filas: readonly FilaDerecho[],
  cadenaIds: readonly number[],
  hoy: string,
): DerechoEfectivo {
  for (const id of cadenaIds) {
    const f = versionVigente(filas, id, hoy);
    if (f) return evaluar(f, hoy);
  }
  return SIN_DERECHO;
}

function evaluar(f: FilaDerecho, hoy: string): DerechoEfectivo {
  const finGracia = f.hasta ? sumarDias(f.hasta, f.dias_gracia) : null;
  const estado: EstadoDerecho =
    f.estado === 'suspendido'
      ? 'suspendido'
      : hoy < f.desde
        ? 'por_empezar'
        : f.hasta && hoy > f.hasta
          ? finGracia && hoy <= finGracia
            ? 'gracia'
            : 'caducado'
          : 'vigente';
  return {
    estado,
    modalidad: f.modalidad,
    ficticia: Boolean(f.ficticia),
    modulos: leerModulos(f.modulos),
    hasta: f.hasta,
    fin_gracia: finGracia,
    origen_id: f.organizacion_id,
    version: f.version,
  };
}

/** Con el derecho así, solo se puede mirar (y exportar): ni se cambia ni se borra nada. */
export const soloLecturaPorDerecho = (d: Pick<DerechoEfectivo, 'estado'>): boolean =>
  d.estado === 'caducado' || d.estado === 'por_empezar' || d.estado === 'suspendido';

/** ¿Deja el derecho usar este módulo? */
export const moduloPermitido = (d: Pick<DerechoEfectivo, 'modulos'>, m: Modulo): boolean =>
  d.modulos === null || d.modulos.includes(m);

/** El motivo, para la persona, de que con este derecho no se pueda cambiar nada. */
export function motivoSoloLectura(d: Pick<DerechoEfectivo, 'estado'>): string {
  if (d.estado === 'suspendido') return 'El derecho de uso de esta organización está suspendido: solo se puede mirar';
  if (d.estado === 'por_empezar')
    return 'El derecho de uso de esta organización aún no ha empezado: solo se puede mirar';
  return 'El derecho de uso de esta organización ha caducado: se puede mirar y exportar, pero no cambiar nada';
}

/**
 * Comprueba los módulos de un derecho: que existan y que no falte ninguno que otro necesite. Devuelve la lista
 * normalizada ('*' para todos).
 */
export function comprobarModulos(v: unknown): string {
  if (v === '*' || v === null || v === undefined) return '*';
  if (!Array.isArray(v)) fail(400, 'Los módulos son una lista, o «*» para todos');
  const lista = [...new Set(v.map(String))];
  for (const m of lista) if (!esModulo(m)) fail(400, `El módulo ${m} no existe`);
  const elegidos = lista as Modulo[];
  const rotas = elegidos.flatMap((m) =>
    requiere(m)
      .filter((r) => !elegidos.includes(r))
      .map((r) => [m, r] as const),
  );
  if (rotas.length)
    fail(
      409,
      rotas
        .map(([m, r]) => `«${MODULOS[m].nombre}» necesita «${MODULOS[r].nombre}»`)
        .join('; ')
        .concat(': añade también el que necesita.'),
    );
  return NOMBRES_MODULOS.filter((m) => elegidos.includes(m)).join(',');
}

/** Comprueba la vigencia: fechas válidas y el fin después del inicio. */
export function comprobarVigencia(desde: string, hasta: string | null): void {
  const fecha = (f: string) => /^\d{4}-\d{2}-\d{2}$/.test(f) && !Number.isNaN(Date.parse(`${f}T00:00:00Z`));
  if (!fecha(desde)) fail(400, 'El inicio es una fecha (AAAA-MM-DD)');
  if (hasta !== null && !fecha(hasta)) fail(400, 'El fin es una fecha (AAAA-MM-DD), o vacío si no tiene');
  if (hasta !== null && hasta < desde) fail(400, 'El fin no puede ser antes del inicio');
}

/** Lo que perdería una organización al pasar de un derecho a otro: módulos que deja de poder usar. */
export function modulosQueSePierden(antes: Modulo[] | null, despues: Modulo[] | null): Modulo[] {
  if (despues === null) return [];
  const eran = antes ?? NOMBRES_MODULOS;
  return eran.filter((m) => !despues.includes(m));
}

// ── Cuotas ───────────────────────────────────────────────────────────────────────────────────────────────────

export const METRICAS = {
  personas: { nombre: 'Personas', unidad: 'personas' },
  maquinas: { nombre: 'Máquinas y equipos', unidad: 'máquinas' },
  cuentas_tecnicas: { nombre: 'Cuentas técnicas (integraciones)', unidad: 'cuentas' },
  almacenamiento: { nombre: 'Almacenamiento de archivos', unidad: 'MB' },
} as const;
export type Metrica = keyof typeof METRICAS;
export const NOMBRES_METRICAS = Object.keys(METRICAS) as Metrica[];
export const esMetrica = (v: unknown): v is Metrica => typeof v === 'string' && v in METRICAS;

/** Un MB del almacenamiento: 1 MiB (1.048.576 bytes), como lo cuentan los sistemas de archivos. */
export const BYTES_MB = 1_048_576;
/** MB que ocupan unos bytes (sin redondear: para comparar con el límite). */
export const mbDe = (bytes: number): number => bytes / BYTES_MB;
/** Una cantidad para enseñarla: entera tal cual; con decimales (MB), redondeada hacia arriba a una décima. */
export const cifra = (n: number): string =>
  Number.isInteger(n) ? String(n) : (Math.ceil(n * 10) / 10).toFixed(1).replace('.', ',');

export interface Cuota {
  organizacion_id: number;
  metrica: Metrica;
  aviso: number | null;
  limite: number | null;
  duro: boolean;
}

/**
 * Cómo está el consumo frente a su cuota: normal, aviso (ha llegado al umbral de aviso) o lleno (ha llegado al límite).
 * Un límite que solo informa (no duro) nunca bloquea.
 */
export type NivelConsumo = 'normal' | 'aviso' | 'lleno';
export function nivel(consumo: number, c: Pick<Cuota, 'aviso' | 'limite'>): NivelConsumo {
  if (c.limite !== null && consumo >= c.limite) return 'lleno';
  if (c.aviso !== null && consumo >= c.aviso) return 'aviso';
  return 'normal';
}

/** Comprueba una cuota: números enteros sin signo, y el aviso no por encima del límite. */
export function comprobarCuota(aviso: unknown, limite: unknown): { aviso: number | null; limite: number | null } {
  const num = (v: unknown, que: string) => {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    if (!Number.isInteger(n) || n < 0 || n > 1_000_000) fail(400, `${que} es un número entero entre 0 y 1.000.000`);
    return n;
  };
  const a = num(aviso, 'El aviso');
  const l = num(limite, 'El límite');
  if (a !== null && l !== null && a > l) fail(400, 'El aviso no puede ser mayor que el límite');
  return { aviso: a, limite: l };
}

/**
 * Antes de dar de alta `nuevos` cosas que cuentan en una cuota: si con ellas se pasa de un límite duro, no se deja (409). No se borra
 * nada: lo que ya hay sigue igual.
 */
export function comprobarAlta(metrica: Metrica, consumo: number, cuotas: readonly Cuota[], nuevos = 1): void {
  for (const c of cuotas)
    if (c.metrica === metrica && c.duro && c.limite !== null && consumo + nuevos > c.limite)
      fail(
        409,
        (consumo >= c.limite
          ? `Se ha llegado al límite de ${METRICAS[metrica].unidad} del derecho de uso (${cifra(consumo)} de ${c.limite}). `
          : `Con ${cifra(nuevos)} más se pasaría del límite de ${METRICAS[metrica].unidad} del derecho de uso (hay ${cifra(consumo)} de ${c.limite}). `) +
          'No se puede dar de alta más hasta que se amplíe; no se ha borrado nada.',
      );
}

/** Periodo de medición (mes) de una fecha AAAA-MM-DD. */
export const periodoDe = (fecha: string): string => fecha.slice(0, 7);
