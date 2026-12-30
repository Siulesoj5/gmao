import { fail } from '../../../shared/errors.ts';
import type { Permiso } from '../../usuarios/domain/roles.ts';

/**
 * Catálogo de conectores (ADR 0046). Cada conector dice por qué canal llega, su versión, qué se le puede configurar,
 * qué eventos admite con qué datos y qué permisos necesita la cuenta técnica con la que entra. Todos pasan por los
 * mismos controles: la integración tiene que estar activa en la organización, el evento se valida contra su
 * definición y lo que hace lo hace con la ruta de siempre, como la cuenta técnica. Reglas sin base de datos.
 */

export type Canal = 'api' | 'eventos' | 'ficheros';

/** Un dato de un evento o de la configuración: entero, número, texto corto, fecha o sí/no. */
export interface Campo {
  tipo: 'entero' | 'numero' | 'texto' | 'fecha' | 'si_no';
  nombre: string;
  obligatorio?: boolean;
  min?: number;
  max?: number;
}

export interface TipoEvento {
  nombre: string;
  datos: Readonly<Record<string, Campo>>;
}

export interface Conector {
  nombre: string;
  descripcion: string;
  canal: Canal;
  version: number;
  configuracion: Readonly<Record<string, Campo>>;
  eventos: Readonly<Record<string, TipoEvento>>;
  /** Lo que tiene que poder hacer su cuenta técnica (permisos mínimos: ni más ni menos de lo que usa). */
  permisos: readonly Permiso[];
}

export const CONECTORES = {
  sensores: {
    nombre: 'Sensores y monitorización',
    descripcion:
      'Sistemas de monitorización, sensores o SCADA que envían medidas y alarmas. Una medida se apunta en su punto de ' +
      'medida; una alarma puede abrir un aviso de avería, nunca una actuación sobre la máquina.',
    canal: 'eventos',
    version: 1,
    configuracion: {
      avisos: { tipo: 'si_no', nombre: 'Abrir un aviso con cada alarma' },
    },
    eventos: {
      medida: {
        nombre: 'Medida',
        datos: {
          punto: { tipo: 'entero', nombre: 'Punto de medida', obligatorio: true, min: 1 },
          valor: { tipo: 'numero', nombre: 'Valor', obligatorio: true, min: -1e9, max: 1e9 },
          fecha: { tipo: 'fecha', nombre: 'Fecha' },
        },
      },
      alarma: {
        nombre: 'Alarma',
        datos: {
          maquina: { tipo: 'texto', nombre: 'Código de la máquina', obligatorio: true, max: 40 },
          mensaje: { tipo: 'texto', nombre: 'Mensaje', obligatorio: true, max: 200 },
          gravedad: { tipo: 'entero', nombre: 'Gravedad (1 la más alta)', min: 1, max: 4 },
        },
      },
    },
    permisos: ['ordenes.avisar', 'preventivo.medir'],
  },
} as const satisfies Record<string, Conector>;

export type ClaveConector = keyof typeof CONECTORES;
export const esConector = (v: unknown): v is ClaveConector => typeof v === 'string' && Object.hasOwn(CONECTORES, v);

export type Valor = string | number | boolean;

/** Comprueba unos datos contra sus campos. Solo se guardan los campos definidos: lo demás se descarta. */
export function comprobarCampos(
  campos: Readonly<Record<string, Campo>>,
  v: unknown,
  que: string,
): Record<string, Valor> {
  if (v === undefined || v === null) v = {};
  if (typeof v !== 'object' || Array.isArray(v)) fail(400, `${que}: tiene que ser un objeto`);
  const entrada = v as Record<string, unknown>;
  const salida: Record<string, Valor> = {};
  for (const [k, c] of Object.entries(campos)) {
    const x = entrada[k];
    if (x === undefined || x === null || x === '') {
      if (c.obligatorio) fail(400, `${que}: falta ${c.nombre.toLowerCase()}`);
      continue;
    }
    salida[k] = valor(c, x, `${que}: ${c.nombre.toLowerCase()}`);
  }
  return salida;
}

function valor(c: Campo, x: unknown, que: string): Valor {
  if (c.tipo === 'si_no') {
    if (typeof x !== 'boolean') fail(400, `${que} tiene que ser sí o no`);
    return x;
  }
  if (c.tipo === 'texto' || c.tipo === 'fecha') {
    if (typeof x !== 'string' || !x.trim()) fail(400, `${que} tiene que ser un texto`);
    const t = x.trim();
    if (c.tipo === 'fecha' && (!/^\d{4}-\d{2}-\d{2}$/.test(t) || Number.isNaN(Date.parse(t))))
      fail(400, `${que} tiene que ser una fecha AAAA-MM-DD`);
    if (c.max !== undefined && t.length > c.max) fail(400, `${que}: como mucho ${c.max} caracteres`);
    return t;
  }
  const n = typeof x === 'number' ? x : NaN;
  if (!Number.isFinite(n) || (c.tipo === 'entero' && !Number.isInteger(n)))
    fail(400, `${que} tiene que ser un número${c.tipo === 'entero' ? ' entero' : ''}`);
  if ((c.min !== undefined && n < c.min) || (c.max !== undefined && n > c.max))
    fail(400, `${que} tiene que estar entre ${c.min} y ${c.max}`);
  return n;
}

/** Un evento recibido: el tipo tiene que ser uno de los del conector y sus datos, los suyos. */
export function comprobarEvento(
  conector: ClaveConector,
  tipo: unknown,
  datos: unknown,
): { tipo: string; datos: Record<string, Valor> } {
  const eventos: Readonly<Record<string, TipoEvento>> = CONECTORES[conector].eventos;
  if (typeof tipo !== 'string' || !Object.hasOwn(eventos, tipo))
    fail(400, `Este conector no admite eventos «${String(tipo)}»: solo ${Object.keys(eventos).join(', ')}`);
  return { tipo, datos: comprobarCampos(eventos[tipo]!.datos, datos, eventos[tipo]!.nombre) };
}

/** La clave con la que el sistema de fuera identifica el evento: la misma clave es el mismo evento. */
export function comprobarClave(v: unknown): string {
  if (typeof v !== 'string' || !/^[\w.:-]{1,100}$/.test(v))
    fail(400, 'La clave del evento tiene que ser un texto de 1 a 100 letras, números, puntos, guiones o dos puntos');
  return v;
}

/** Permisos que le faltan a la cuenta técnica para este conector (vacío si los tiene todos). */
export const permisosQueFaltan = (conector: ClaveConector, tiene: readonly string[]): Permiso[] =>
  CONECTORES[conector].permisos.filter((p) => !tiene.includes(p));

export const ESTADOS_INTEGRACION = ['activa', 'pausada', 'revocada'] as const;
export type EstadoIntegracion = (typeof ESTADOS_INTEGRACION)[number];

/** Pausar y reanudar van y vienen; revocar no tiene vuelta (se crea otra). */
export function comprobarCambioEstado(de: EstadoIntegracion, a: EstadoIntegracion): void {
  if (de === 'revocada') fail(409, 'Una integración revocada no vuelve: crea otra');
  if (de === a) fail(409, `La integración ya está ${a}`);
}

/** Prioridad del aviso según la gravedad de la alarma: la 1 es la más urgente; sin gravedad, la normal (3). */
export const prioridadDeAlarma = (gravedad: number | undefined): number => gravedad ?? 3;
