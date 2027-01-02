import { fail } from '../../../shared/errors.ts';

/**
 * Herencia de la configuración entre organizaciones: lo que no se pone en una organización se toma de la de arriba,
 * y arriba del todo vale el valor por defecto. Sirve igual para los ajustes y para los módulos activados.
 * Reglas sin base de datos.
 */

/**
 * Tipo de valor de un ajuste: decide cómo se comprueba y cómo se pide en la pantalla.
 * - `moneda`: un código ISO 4217 de la tabla de monedas.
 * - `entero`: un número entero entre `min` y `max`, en la `unidad` que se indica.
 * - `importe`: una cantidad de dinero, sin negativos y con dos decimales como mucho, en la moneda de la organización.
 * - `si_no`: '1' (sí) o '0' (no).
 */
export type TipoAjuste = 'moneda' | 'entero' | 'importe' | 'si_no';

/**
 * Categoría de un parámetro: dice quién lo puede cambiar. Los técnicos solo se cambian desde la organización central
 * y con `ajustes.gestionar`; el resto, quien administra la organización.
 */
export const CATEGORIAS_PARAMETRO = {
  tecnico: 'Técnico',
  funcional: 'Funcional',
  organizativo: 'Organizativo',
  operativo: 'Operativo',
  presentacion: 'Presentación',
} as const;
export type CategoriaParametro = keyof typeof CATEGORIAS_PARAMETRO;

/**
 * Riesgo de cambiar un parámetro. Un cambio de riesgo alto pide motivo y, si la organización lo tiene así
 * (ajuste «aprobar_cambios_de_riesgo»), queda pendiente hasta que lo apruebe otra persona.
 */
export type RiesgoParametro = 'normal' | 'alto';

export interface DefinicionAjuste {
  nombre: string;
  /** Lo que se explica bajo el nombre, para que no haga falta ponerlo entre paréntesis. */
  ayuda?: string;
  tipo: TipoAjuste;
  categoria: CategoriaParametro;
  riesgo: RiesgoParametro;
  defecto: string;
  min?: number;
  max?: number;
  unidad?: string;
}

/** Importe máximo de un umbral: mil millones, más que cualquier presupuesto de mantenimiento razonable. */
export const IMPORTE_MAXIMO = 1e9;

/** Los ajustes que se pueden poner por organización, con su tipo y su valor por defecto. */
export const AJUSTES = {
  moneda: { nombre: 'Moneda', tipo: 'moneda', categoria: 'organizativo', riesgo: 'normal', defecto: 'EUR' },
  dias_aviso_caducidad: {
    nombre: 'Días de antelación para avisar de habilitaciones, homologaciones y calibraciones que caducan',
    tipo: 'entero',
    categoria: 'operativo',
    riesgo: 'normal',
    defecto: '30',
    min: 0,
    max: 365,
    unidad: 'días',
  },
  hueco_urgencias: {
    nombre: 'Parte de cada jornada que se deja libre para urgencias',
    ayuda: '0: no se deja ningún hueco. El plan avisa cuando se llena, y el reparto propuesto no lo ocupa.',
    tipo: 'entero',
    categoria: 'funcional',
    riesgo: 'normal',
    defecto: '0',
    min: 0,
    max: 80,
    unidad: '%',
  },
  umbral_aprobacion_gasto: {
    nombre: 'Presupuesto externo por debajo del cual no hace falta aprobar el gasto',
    ayuda: '0: siempre hace falta aprobarlo.',
    tipo: 'importe',
    categoria: 'funcional',
    riesgo: 'alto',
    defecto: '0',
  },
  umbral_aprobacion_compra: {
    nombre: 'Solicitud de compra que puede decidir quien lleva el almacén',
    ayuda: 'Desde este importe la decide quien aprueba las compras. 0: las decide todas quien aprueba las compras.',
    tipo: 'importe',
    categoria: 'funcional',
    riesgo: 'alto',
    defecto: '500',
  },
  parar_sin_presupuesto: {
    nombre: 'Parar los encargos a proveedores que no caben en el presupuesto',
    ayuda: 'Si no, solo se avisa. Los urgentes y los que tienen peligro se pueden aprobar siempre, explicando por qué.',
    tipo: 'si_no',
    categoria: 'funcional',
    riesgo: 'alto',
    defecto: '0',
  },
  pasar_todo_lo_que_sobra: {
    nombre: 'Se puede pasar al año siguiente todo lo que sobra del presupuesto',
    ayuda: 'Si no, solo lo que ya estaba encargado a un proveedor y no ha terminado.',
    tipo: 'si_no',
    categoria: 'funcional',
    riesgo: 'alto',
    defecto: '0',
  },
  validar_otra_persona: {
    nombre: 'El trabajo de una orden lo valida alguien que no ha trabajado en ella',
    tipo: 'si_no',
    categoria: 'funcional',
    riesgo: 'alto',
    defecto: '0',
  },
  validar_con_peligro: {
    nombre: 'Los trabajos delicados los valida alguien que no ha trabajado en ellos',
    ayuda:
      'Los que tienen peligro o permiso de trabajo y las inspecciones obligatorias. Si nadie más puede validarlos, vale la misma persona explicando cómo lo ha comprobado.',
    tipo: 'si_no',
    categoria: 'funcional',
    riesgo: 'alto',
    defecto: '1',
  },
  preventivo_solo: {
    nombre: 'Las órdenes del preventivo se mandan solas cuando tocan',
    ayuda:
      'Si no, se proponen y alguien las acepta. Cada plan puede decir lo contrario. Las inspecciones obligatorias se mandan siempre.',
    tipo: 'si_no',
    categoria: 'funcional',
    riesgo: 'normal',
    defecto: '0',
  },
  preventivo_tope: {
    nombre: 'Cuántas órdenes del preventivo se mandan solas al día, como mucho',
    ayuda: 'Las demás se proponen, para que no salgan muchas de golpe por un error. 0: sin límite.',
    tipo: 'entero',
    categoria: 'funcional',
    riesgo: 'normal',
    defecto: '50',
    min: 0,
    max: 1000,
    unidad: 'órdenes',
  },
  aprobar_planes: {
    nombre: 'Los planes nuevos y sus cambios los aprueba otra persona',
    ayuda:
      'Vale para los de mantenimiento y los de control. Mientras tanto vale lo de antes, y los planes nuevos esperan parados.',
    tipo: 'si_no',
    categoria: 'funcional',
    riesgo: 'alto',
    defecto: '0',
  },
  dias_escalar_calidad: {
    nombre: 'Días de retraso en calidad para avisar también a quien planifica',
    ayuda: 'Para no conformidades, acciones, auditorías y proyectos de mejora. 0: no se le avisa.',
    tipo: 'entero',
    categoria: 'operativo',
    riesgo: 'normal',
    defecto: '7',
    min: 0,
    max: 90,
    unidad: 'días',
  },
  riesgo_calidad_medio: {
    nombre: 'Puntos desde los que un riesgo de calidad es medio',
    ayuda: 'Probabilidad por impacto, de 1 a 25. Lo ya valorado no cambia.',
    ...{ tipo: 'entero', categoria: 'funcional', riesgo: 'normal', defecto: '5', min: 2, max: 25, unidad: 'puntos' },
  },
  riesgo_calidad_alto: {
    nombre: 'Puntos desde los que un riesgo de calidad es alto',
    ayuda: 'Los altos salen en lo pendiente hasta que se encarga algo.',
    ...{ tipo: 'entero', categoria: 'funcional', riesgo: 'normal', defecto: '12', min: 2, max: 25, unidad: 'puntos' },
  },
  sugerencias_anonimas: {
    nombre: 'Se pueden enviar sugerencias anónimas',
    tipo: 'si_no',
    categoria: 'funcional',
    riesgo: 'normal',
    defecto: '1',
  },
  umbral_doble_aprobacion: {
    nombre: 'Presupuesto externo a partir del cual hacen falta dos aprobaciones de personas distintas',
    ayuda: '0: nunca hacen falta dos.',
    tipo: 'importe',
    categoria: 'funcional',
    riesgo: 'alto',
    defecto: '0',
  },
  aprobar_cambios_de_riesgo: {
    nombre: 'Los cambios de riesgo de la configuración los aprueba otra persona',
    ayuda: 'Apagar un módulo, cambiar un umbral de gasto o imponer algo a las de debajo.',
    tipo: 'si_no',
    categoria: 'organizativo',
    riesgo: 'alto',
    defecto: '0',
  },
  segundo_factor_para_todos: {
    nombre: 'Todas las personas entran con segundo factor',
    ayuda: 'Quien administra lo usa siempre, aunque aquí ponga que no.',
    tipo: 'si_no',
    categoria: 'organizativo',
    riesgo: 'alto',
    defecto: '0',
  },
  minutos_inactividad: {
    nombre: 'Tiempo sin usar el programa tras el que hay que volver a entrar',
    tipo: 'entero',
    categoria: 'organizativo',
    riesgo: 'alto',
    defecto: '480',
    min: 15,
    max: 10080,
    unidad: 'minutos',
  },
} as const satisfies Record<string, DefinicionAjuste>;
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
    rutas: ['/api/planes', '/api/puntos', '/api/gamas', '/api/diagnosticos', '/api/importar/planes'],
    requiere: [],
  },
  correctivo: {
    nombre: 'Panel de correctivo e historial de averías',
    rutas: ['/api/correctivo', '/api/averias'],
    requiere: [],
  },
  plan: { nombre: 'Plan semanal', rutas: ['/api/plan', '/api/paradas'], requiere: [] },
  // Las rondas recorren los puntos de medida del mantenimiento basado en la condición.
  rondas: { nombre: 'Rondas de medida', rutas: ['/api/rondas'], requiere: ['preventivo'] },
  almacen: {
    nombre: 'Almacén de repuestos y herramientas',
    rutas: ['/api/almacen', '/api/importar/repuestos', '/api/entregas', '/api/maletines'],
    requiere: [],
  },
  proveedores: {
    nombre: 'Proveedores',
    rutas: ['/api/proveedores', '/api/valoraciones', '/api/externalizacion', '/api/papeles', '/api/alcance'],
    requiere: [],
  },
  // Una orden externa o mixta lleva un proveedor homologado.
  externos: {
    nombre: 'Servicios externos (órdenes externas, contratos y garantías)',
    rutas: ['/api/coberturas', '/api/externos'],
    requiere: ['proveedores'],
  },
  costes: { nombre: 'Costes y presupuesto', rutas: ['/api/costes', '/api/clases-hora'], requiere: [] },
  produccion: { nombre: 'Producción y OEE', rutas: ['/api/produccion', '/api/oee'], requiere: [] },
  mejora: {
    nombre: 'Causa raíz y acciones de mejora',
    rutas: [
      '/api/analisis',
      '/api/acciones',
      '/api/no-conformidades',
      '/api/auditorias-calidad',
      '/api/tipos-no-conformidad',
      '/api/numeracion-calidad',
      '/api/areas-calidad',
      '/api/campos-calidad',
      '/api/controles',
      '/api/estudios',
      '/api/proyectos',
      '/api/calidad',
      '/api/amfes',
      '/api/autoevaluaciones',
      '/api/sistema-calidad',
      '/api/instrumentos',
    ],
    requiere: [],
  },
  indicadores: { nombre: 'Indicadores', rutas: ['/api/indicadores', '/api/informes'], requiere: [] },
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

/**
 * Comprueba el valor de un ajuste según su tipo y lo devuelve normalizado: el importe con punto decimal y sin ceros
 * de más a la izquierda, el sí/no como '1' o '0'. Que la moneda exista en la tabla de monedas lo mira la ruta.
 */
export function valorAjuste(clave: ClaveAjuste, v: unknown): string {
  const def: DefinicionAjuste = AJUSTES[clave];
  if (def.tipo === 'si_no' && typeof v === 'boolean') return v ? '1' : '0';
  const s = typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '';
  if (!s) fail(400, `Falta el valor de «${def.nombre}»`);
  switch (def.tipo) {
    case 'moneda':
      if (!/^[A-Za-z]{3}$/.test(s)) fail(400, 'La moneda es un código de tres letras (ISO 4217), como EUR');
      return s.toUpperCase();
    case 'entero': {
      const min = def.min ?? 0;
      const max = def.max ?? Number.MAX_SAFE_INTEGER;
      if (!/^\d+$/.test(s) || Number(s) < min || Number(s) > max)
        fail(400, `«${def.nombre}» es un número entero entre ${min} y ${max}`);
      return String(Number(s));
    }
    case 'importe': {
      if (!/^\d+([.,]\d{1,2})?$/.test(s))
        fail(400, `«${def.nombre}» es un importe sin signo, con dos decimales como mucho`);
      const n = Number(s.replace(',', '.'));
      if (n > IMPORTE_MAXIMO) fail(400, `«${def.nombre}» no puede pasar de ${IMPORTE_MAXIMO.toLocaleString('es-ES')}`);
      return String(n);
    }
    case 'si_no':
      if (s !== '0' && s !== '1') fail(400, `«${def.nombre}» es sí o no`);
      return s;
  }
}

export const esClaveAjuste = (v: unknown): v is ClaveAjuste =>
  typeof v === 'string' && (CLAVES_AJUSTE as readonly string[]).includes(v);
export const esModulo = (v: unknown): v is Modulo =>
  typeof v === 'string' && (NOMBRES_MODULOS as readonly string[]).includes(v);
