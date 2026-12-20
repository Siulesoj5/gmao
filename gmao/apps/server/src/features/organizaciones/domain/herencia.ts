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
  umbral_doble_aprobacion: {
    nombre:
      'Presupuesto externo a partir del cual hacen falta dos aprobaciones de personas distintas (vacío o 0: nunca)',
    defecto: '0',
  },
} as const;
export type ClaveAjuste = keyof typeof AJUSTES;
export const CLAVES_AJUSTE = Object.keys(AJUSTES) as ClaveAjuste[];

/**
 * Módulos que se activan o no en cada organización, con las rutas de la API que dejan de responder si está apagado y
 * los módulos que necesitan para funcionar (`requiere`). Lo básico (máquinas, órdenes, personas, tablas maestras,
 * codificación de averías y panel) siempre está. Apagar un módulo no borra nada: sus datos siguen ahí y vuelven a
 * verse al activarlo.
 */
export const MODULOS = {
  preventivo: {
    nombre: 'Preventivo y basado en la condición',
    rutas: ['/api/planes', '/api/puntos', '/api/gamas'],
    requiere: [],
  },
  correctivo: {
    nombre: 'Panel de correctivo e historial de averías',
    rutas: ['/api/correctivo', '/api/averias'],
    requiere: [],
  },
  plan: { nombre: 'Plan semanal', rutas: ['/api/plan'], requiere: [] },
  // Las rondas recorren los puntos de medida del mantenimiento basado en la condición.
  rondas: { nombre: 'Rondas de medida', rutas: ['/api/rondas'], requiere: ['preventivo'] },
  almacen: {
    nombre: 'Almacén de repuestos y herramientas',
    rutas: ['/api/almacen', '/api/importar/repuestos'],
    requiere: [],
  },
  proveedores: { nombre: 'Proveedores', rutas: ['/api/proveedores'], requiere: [] },
  // Una orden externa o mixta lleva un proveedor homologado.
  externos: { nombre: 'Servicios externos (órdenes externas y mixtas)', rutas: [], requiere: ['proveedores'] },
  costes: { nombre: 'Costes y presupuesto', rutas: ['/api/costes'], requiere: [] },
  produccion: { nombre: 'Producción y OEE', rutas: ['/api/produccion', '/api/oee'], requiere: [] },
  mejora: { nombre: 'Causa raíz y acciones de mejora', rutas: ['/api/analisis', '/api/acciones'], requiere: [] },
  indicadores: { nombre: 'Indicadores', rutas: ['/api/indicadores'], requiere: [] },
  sugerencias: { nombre: 'Buzón de sugerencias', rutas: ['/api/sugerencias'], requiere: [] },
} as const satisfies Record<string, { nombre: string; rutas: readonly string[]; requiere: readonly string[] }>;
export type Modulo = keyof typeof MODULOS;
export const NOMBRES_MODULOS = Object.keys(MODULOS) as Modulo[];

/** Los módulos que necesita cada uno, ya tipados. */
export const requiere = (m: Modulo): readonly Modulo[] => MODULOS[m].requiere as readonly Modulo[];

/** Un módulo activado al que le falta otro que necesita. */
export interface DependenciaRota {
  modulo: Modulo;
  falta: Modulo;
}

/** Con los módulos como quedarían, los que estarían activados sin un módulo que necesitan. */
export function dependenciasRotas(activos: Record<Modulo, boolean>): DependenciaRota[] {
  const out: DependenciaRota[] = [];
  for (const m of NOMBRES_MODULOS)
    if (activos[m]) for (const r of requiere(m)) if (!activos[r]) out.push({ modulo: m, falta: r });
  return out;
}

/** Rechaza un cambio que dejaría un módulo sin otro que necesita, explicando cuál y cómo arreglarlo. */
export function comprobarDependencias(activos: Record<Modulo, boolean>): void {
  const rotas = dependenciasRotas(activos);
  if (!rotas.length) return;
  fail(
    409,
    rotas
      .map((d) => `«${MODULOS[d.modulo].nombre}» necesita «${MODULOS[d.falta].nombre}»`)
      .join('; ')
      .concat('. Apaga también el que lo necesita o deja activado el otro. No se borra ningún dato.'),
  );
}

/** El módulo al que pertenece una ruta de la API, o null si es de lo básico. */
export function moduloDeRuta(path: string): Modulo | null {
  for (const m of NOMBRES_MODULOS) {
    if ((MODULOS[m].rutas as readonly string[]).some((r) => path === r || path.startsWith(`${r}/`))) return m;
  }
  return null;
}

/**
 * Un valor resuelto: el que vale, de qué organización viene (null: el valor por defecto), si es de la propia, y si
 * está impuesto (obligatorio) por una organización de arriba (`impuesto_por`), que entonces no se puede cambiar aquí.
 */
export interface Resuelto<V> {
  valor: V;
  origen_id: number | null;
  propio: boolean;
  /** El valor es obligatorio para las organizaciones de debajo de su origen. */
  obligatorio: boolean;
  /** La organización de arriba que lo impone, o null si aquí se puede cambiar. */
  impuesto_por: number | null;
}

/** Lo que se ha puesto en una organización. */
export interface ValorPuesto<K, V> {
  organizacion_id: number;
  clave: K;
  valor: V;
  obligatorio?: boolean;
}

/**
 * Resuelve cada clave recorriendo la cadena de organizaciones (`cadenaIds[0]` es la propia, después las de encima).
 * Primero manda lo obligatorio: el valor que la organización más alta de la cadena haya marcado como obligatorio se
 * impone a todas las de debajo. Si no hay nada obligatorio, vale lo puesto en la más cercana, y si no hay nada, el
 * valor por defecto.
 */
export function resolver<K extends string, V>(
  claves: readonly K[],
  defecto: (k: K) => V,
  cadenaIds: readonly number[],
  valores: readonly ValorPuesto<K, V>[],
): Record<K, Resuelto<V>> {
  const out = {} as Record<K, Resuelto<V>>;
  const propia = cadenaIds[0];
  for (const k of claves) {
    const puestos = cadenaIds
      .map((id) => valores.find((x) => x.organizacion_id === id && x.clave === k))
      .filter((v): v is ValorPuesto<K, V> => v !== undefined);
    const impuesto = [...puestos].reverse().find((v) => v.obligatorio);
    const elegido = impuesto ?? puestos[0];
    out[k] = elegido
      ? {
          valor: elegido.valor,
          origen_id: elegido.organizacion_id,
          propio: elegido.organizacion_id === propia,
          obligatorio: Boolean(elegido.obligatorio),
          impuesto_por: impuesto && impuesto.organizacion_id !== propia ? impuesto.organizacion_id : null,
        }
      : { valor: defecto(k), origen_id: null, propio: false, obligatorio: false, impuesto_por: null };
  }
  return out;
}

export const resolverAjustes = (cadenaIds: readonly number[], valores: readonly ValorPuesto<ClaveAjuste, string>[]) =>
  resolver(CLAVES_AJUSTE, (k) => AJUSTES[k].defecto as string, cadenaIds, valores);

export const resolverModulos = (cadenaIds: readonly number[], valores: readonly ValorPuesto<Modulo, boolean>[]) =>
  resolver(NOMBRES_MODULOS, () => true, cadenaIds, valores);

/** Rechaza cambiar aquí algo que impone una organización de arriba. */
export function comprobarNoImpuesto(nombre: string, r: Resuelto<unknown>, nombreOrigen: string | null): void {
  if (r.impuesto_por !== null)
    fail(
      409,
      `«${nombre}» es obligatorio por decisión de ${nombreOrigen ?? 'una organización de arriba'}: aquí no se puede cambiar`,
    );
}

/** Comprueba el valor de un ajuste antes de guardarlo. */
export function valorAjuste(clave: ClaveAjuste, v: unknown): string {
  const s = typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '';
  if (!s) fail(400, `Falta el valor de «${AJUSTES[clave].nombre}»`);
  if (clave === 'moneda' && !/^[A-Z]{3}$/.test(s)) fail(400, 'La moneda es un código de tres letras (ISO 4217)');
  if (clave === 'dias_aviso_caducidad' && !/^\d{1,3}$/.test(s)) fail(400, 'Los días son un número entre 0 y 999');
  if (
    (clave === 'umbral_aprobacion_gasto' || clave === 'umbral_doble_aprobacion') &&
    !(Number(s) >= 0 && Number(s) <= 1e9)
  )
    fail(400, 'El umbral es un importe positivo');
  if (clave === 'sugerencias_anonimas' && s !== '0' && s !== '1') fail(400, 'Pon 1 (sí) o 0 (no)');
  return s.slice(0, 60);
}

export const esClaveAjuste = (v: unknown): v is ClaveAjuste =>
  typeof v === 'string' && (CLAVES_AJUSTE as readonly string[]).includes(v);
export const esModulo = (v: unknown): v is Modulo =>
  typeof v === 'string' && (NOMBRES_MODULOS as readonly string[]).includes(v);
