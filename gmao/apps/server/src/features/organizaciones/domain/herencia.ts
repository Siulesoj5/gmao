import { fail } from '../../../shared/errors.ts';

/**
 * Herencia de la configuración entre organizaciones: lo que no se pone en una organización se toma de la de arriba,
 * y arriba del todo vale el valor por defecto. Sirve igual para los ajustes y para los módulos activados.
 * Reglas sin base de datos.
 */

/** Los ajustes que se pueden poner por organización, con su valor por defecto. */
export const AJUSTES = {
  moneda: { nombre: 'Moneda', defecto: 'EUR' },
  dias_aviso_caducidad: {
    nombre: 'Días de antelación para avisar de habilitaciones, homologaciones y calibraciones que caducan',
    defecto: '30',
  },
  umbral_aprobacion_gasto: {
    nombre: 'Presupuesto externo por debajo del cual no hace falta aprobar el gasto',
    defecto: '0',
  },
  sugerencias_anonimas: { nombre: 'Se pueden enviar sugerencias anónimas (1 sí, 0 no)', defecto: '1' },
} as const;
export type ClaveAjuste = keyof typeof AJUSTES;
export const CLAVES_AJUSTE = Object.keys(AJUSTES) as ClaveAjuste[];

/**
 * Módulos que se activan o no en cada organización, con las rutas de la API que dejan de responder si está apagado.
 * Lo básico (máquinas, órdenes, personas, tablas maestras, codificación de averías y panel) siempre está.
 */
export const MODULOS = {
  preventivo: { nombre: 'Preventivo y basado en la condición', rutas: ['/api/planes', '/api/puntos', '/api/gamas'] },
  correctivo: { nombre: 'Panel de correctivo e historial de averías', rutas: ['/api/correctivo', '/api/averias'] },
  plan: { nombre: 'Plan semanal', rutas: ['/api/plan'] },
  rondas: { nombre: 'Rondas de medida', rutas: ['/api/rondas'] },
  almacen: { nombre: 'Almacén de repuestos y herramientas', rutas: ['/api/almacen', '/api/importar/repuestos'] },
  proveedores: { nombre: 'Proveedores', rutas: ['/api/proveedores'] },
  externos: { nombre: 'Servicios externos (órdenes externas y mixtas)', rutas: [] },
  costes: { nombre: 'Costes y presupuesto', rutas: ['/api/costes'] },
  produccion: { nombre: 'Producción y OEE', rutas: ['/api/produccion', '/api/oee'] },
  mejora: { nombre: 'Causa raíz y acciones de mejora', rutas: ['/api/analisis', '/api/acciones'] },
  indicadores: { nombre: 'Indicadores', rutas: ['/api/indicadores'] },
  sugerencias: { nombre: 'Buzón de sugerencias', rutas: ['/api/sugerencias'] },
} as const satisfies Record<string, { nombre: string; rutas: readonly string[] }>;
export type Modulo = keyof typeof MODULOS;
export const NOMBRES_MODULOS = Object.keys(MODULOS) as Modulo[];

/** El módulo al que pertenece una ruta de la API, o null si es de lo básico. */
export function moduloDeRuta(path: string): Modulo | null {
  for (const m of NOMBRES_MODULOS) {
    if ((MODULOS[m].rutas as readonly string[]).some((r) => path === r || path.startsWith(`${r}/`))) return m;
  }
  return null;
}

/** Un valor resuelto: el que vale, de qué organización viene (null: el valor por defecto) y si es de la propia. */
export interface Resuelto<V> {
  valor: V;
  origen_id: number | null;
  propio: boolean;
}

/**
 * Resuelve cada clave recorriendo la cadena de organizaciones de abajo arriba (`cadenaIds[0]` es la propia).
 * `valores` tiene lo que se ha puesto en cada organización.
 */
export function resolver<K extends string, V>(
  claves: readonly K[],
  defecto: (k: K) => V,
  cadenaIds: readonly number[],
  valores: readonly { organizacion_id: number; clave: K; valor: V }[],
): Record<K, Resuelto<V>> {
  const out = {} as Record<K, Resuelto<V>>;
  for (const k of claves) {
    out[k] = { valor: defecto(k), origen_id: null, propio: false };
    for (const id of cadenaIds) {
      const v = valores.find((x) => x.organizacion_id === id && x.clave === k);
      if (v) {
        out[k] = { valor: v.valor, origen_id: id, propio: id === cadenaIds[0] };
        break;
      }
    }
  }
  return out;
}

export const resolverAjustes = (
  cadenaIds: readonly number[],
  valores: readonly { organizacion_id: number; clave: ClaveAjuste; valor: string }[],
) => resolver(CLAVES_AJUSTE, (k) => AJUSTES[k].defecto as string, cadenaIds, valores);

export const resolverModulos = (
  cadenaIds: readonly number[],
  valores: readonly { organizacion_id: number; clave: Modulo; valor: boolean }[],
) => resolver(NOMBRES_MODULOS, () => true, cadenaIds, valores);

/** Comprueba el valor de un ajuste antes de guardarlo. */
export function valorAjuste(clave: ClaveAjuste, v: unknown): string {
  const s = typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '';
  if (!s) fail(400, `Falta el valor de «${AJUSTES[clave].nombre}»`);
  if (clave === 'moneda' && !/^[A-Z]{3}$/.test(s)) fail(400, 'La moneda es un código de tres letras (ISO 4217)');
  if (clave === 'dias_aviso_caducidad' && !/^\d{1,3}$/.test(s)) fail(400, 'Los días son un número entre 0 y 999');
  if (clave === 'umbral_aprobacion_gasto' && !(Number(s) >= 0 && Number(s) <= 1e9))
    fail(400, 'El umbral es un importe positivo');
  if (clave === 'sugerencias_anonimas' && s !== '0' && s !== '1') fail(400, 'Pon 1 (sí) o 0 (no)');
  return s.slice(0, 60);
}

export const esClaveAjuste = (v: unknown): v is ClaveAjuste =>
  typeof v === 'string' && (CLAVES_AJUSTE as readonly string[]).includes(v);
export const esModulo = (v: unknown): v is Modulo =>
  typeof v === 'string' && (NOMBRES_MODULOS as readonly string[]).includes(v);
