import { fail } from '../../../shared/errors.ts';
import type { Permiso } from '../../usuarios/domain/roles.ts';
import { normalizar } from '../../maestros/domain/normalizar.ts';

/**
 * Migrar desde otro programa (otro GMAO, un ERP, una base de datos, una hoja): su exportación no tiene nuestros títulos
 * ni nuestros valores. Una correspondencia dice qué columna suya es qué campo nuestro, qué valor suyo es qué valor
 * nuestro («Crítica» → «A») y qué poner cuando no lo trae. Se aplica en el servidor antes de validar, así que vale igual
 * para la pantalla y para un programa que llame a la API con sus filas tal cual.
 */

export const TIPOS_CARGA = ['activos', 'repuestos', 'planes', 'personas'] as const;
export type TipoCarga = (typeof TIPOS_CARGA)[number];

/** Cómo se llama cada carga, con qué permiso se hace y de qué módulo es. */
export const CARGAS = {
  activos: { nombre: 'máquinas', permiso: 'activos.editar', modulo: 'activos' },
  repuestos: { nombre: 'repuestos', permiso: 'almacen.gestionar', modulo: 'almacen' },
  planes: { nombre: 'planes de mantenimiento', permiso: 'preventivo.gestionar', modulo: 'preventivo' },
  personas: { nombre: 'personas', permiso: 'usuarios.gestionar', modulo: 'usuarios' },
} as const satisfies Record<TipoCarga, { nombre: string; permiso: Permiso; modulo: string }>;

/** Los campos de cada carga: los mismos títulos que la plantilla. */
export const CAMPOS: Record<TipoCarga, readonly string[]> = {
  activos: [
    'codigo',
    'nombre',
    'clase',
    'ubicacion',
    'criticidad',
    'fabricante',
    'modelo',
    'anio',
    'numero_serie',
    'fecha_puesta_servicio',
    'valor_reposicion',
    'ciclo_ideal_s',
    'notas',
    'titularidad',
    'fecha_compra',
    'coste_compra',
    'serie_motivo',
  ],
  repuestos: [
    'codigo',
    'descripcion',
    'clase',
    'familia',
    'unidad',
    'fabricante',
    'referencia_fabricante',
    'proveedor',
    'referencia_proveedor',
    'precio',
    'stock_minimo',
    'stock_maximo',
    'punto_pedido',
    'critico',
    'notas',
    'parecido_motivo',
  ],
  planes: [
    'maquina',
    'titulo',
    'cada',
    'unidad',
    'instrucciones',
    'especialidad',
    'gama',
    'tipo_inspeccion',
    'proveedor',
    'coste_servicio',
    'ultima_fecha',
    'ultimas_horas',
    'cada_horas',
    'fija',
    'antelacion_dias',
    'margen_dias',
    'origen',
    'evita',
  ],
  personas: [
    'nombre',
    'email',
    'rol',
    'especialidad',
    'tipologia',
    'fin_acceso',
    'responsable',
    'telefono',
    'puesto',
    'email_contacto',
    'funciones',
    'coste_hora',
    'horas_semana',
    'notas',
  ],
};

/** El código de cada ficha, y el email de cada persona, sale de su fila: no tiene sentido ponerle uno fijo a todas. */
const SIN_FIJO = new Set(['codigo', 'email']);

export const MAX_COLUMNAS = 60;
export const MAX_VALORES = 500;
const MAX_TEXTO = 200;

/** Un título de columna como lo deja la pantalla al leer la hoja: sin tildes, en minúsculas y con _ entre palabras. */
export const claveColumna = (titulo: string): string =>
  titulo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

export interface Correspondencia {
  columnas: Record<string, string>;
  valores: Record<string, Record<string, string>>;
  fijos: Record<string, string>;
}

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function texto(v: unknown, que: string): string {
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  if (typeof v !== 'string') fail(400, `${que}: tiene que ser un texto`);
  const t = v.trim();
  if (t.length > MAX_TEXTO) fail(400, `${que}: como mucho ${String(MAX_TEXTO)} caracteres`);
  return t;
}

/**
 * Comprueba una correspondencia antes de guardarla. Cada columna de origen va a un campo de la carga, y dos columnas no
 * van al mismo campo (no se sabría cuál vale). Los valores y los fijos solo para campos de la carga.
 */
export function leerCorrespondencia(tipo: TipoCarga, v: Record<string, unknown>): Correspondencia {
  const campos = new Set(CAMPOS[tipo]);
  const campo = (c: unknown, que: string): string => {
    const t = texto(c, que);
    if (!campos.has(t)) fail(400, `${que}: «${t}» no es un campo de la carga`);
    return t;
  };
  if (!esObjeto(v.columnas)) fail(400, 'Faltan las columnas');
  const entradas = Object.entries(v.columnas);
  if (entradas.length === 0) fail(400, 'Di al menos qué columna es cada campo');
  if (entradas.length > MAX_COLUMNAS) fail(400, `Como mucho ${String(MAX_COLUMNAS)} columnas`);
  const columnas: Record<string, string> = {};
  const destinos = new Map<string, string>();
  for (const [origen, destino] of entradas) {
    const k = claveColumna(texto(origen, 'Columna'));
    if (!k) fail(400, 'Hay una columna sin título');
    if (k in columnas) fail(400, `La columna «${origen}» está dos veces`);
    const d = campo(destino, `Columna «${origen}»`);
    const otra = destinos.get(d);
    if (otra !== undefined) fail(400, `«${otra}» y «${origen}» van las dos a ${d}: elige una`);
    destinos.set(d, origen);
    columnas[k] = d;
  }
  const valores: Correspondencia['valores'] = {};
  if (v.valores !== undefined) {
    if (!esObjeto(v.valores)) fail(400, 'Valores no válidos');
    for (const [c, tabla] of Object.entries(v.valores)) {
      const d = campo(c, 'Valores');
      if (!esObjeto(tabla)) fail(400, `Valores de ${d} no válidos`);
      const pares = Object.entries(tabla);
      if (pares.length > MAX_VALORES) fail(400, `Como mucho ${String(MAX_VALORES)} valores por campo`);
      const t: Record<string, string> = {};
      for (const [de, a] of pares) {
        const k = normalizar(texto(de, `Valor de ${d}`));
        if (!k) fail(400, `Hay un valor vacío en ${d}`);
        if (k in t) fail(400, `El valor «${de}» de ${d} está dos veces`);
        t[k] = texto(a, `Valor de ${d}`);
      }
      if (pares.length) valores[d] = t;
    }
  }
  const fijos: Record<string, string> = {};
  if (v.fijos !== undefined) {
    if (!esObjeto(v.fijos)) fail(400, 'Valores fijos no válidos');
    for (const [c, valor] of Object.entries(v.fijos)) {
      const d = campo(c, 'Valor fijo');
      if (SIN_FIJO.has(d)) fail(400, 'El código no puede ser el mismo para todas');
      const t = texto(valor, `Valor fijo de ${d}`);
      if (t) fijos[d] = t;
    }
  }
  return { columnas, valores, fijos };
}

const vacio = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');

/**
 * Aplica una correspondencia a las filas. Por cada fila: las columnas con correspondencia pasan a su campo; las que ya
 * se llaman como un campo pasan tal cual, salvo que otra columna vaya a ese campo; las demás no se usan y se dicen. Si
 * el campo queda vacío, se pone el fijo. Al final, si el valor está en la tabla de valores de su campo, se cambia.
 */
export function aplicarCorrespondencia(
  tipo: TipoCarga,
  filas: readonly Record<string, unknown>[],
  k: Correspondencia,
): { filas: Record<string, unknown>[]; sin_usar: string[] } {
  const campos = new Set(CAMPOS[tipo]);
  const mapeados = new Set(Object.values(k.columnas));
  const sinUsar = new Set<string>();
  const salida = filas.map((f) => {
    const out: Record<string, unknown> = {};
    for (const [col, v] of Object.entries(f)) {
      const destino = k.columnas[claveColumna(col)];
      if (destino !== undefined) out[destino] = v;
      else if (campos.has(col) && !mapeados.has(col)) out[col] ??= v;
      else sinUsar.add(col);
    }
    for (const [c, v] of Object.entries(k.fijos)) if (vacio(out[c])) out[c] = v;
    for (const [c, tabla] of Object.entries(k.valores)) {
      const v = out[c];
      if (typeof v !== 'string' && typeof v !== 'number') continue;
      const nuevo = tabla[normalizar(String(v))];
      if (nuevo !== undefined) out[c] = nuevo;
    }
    return out;
  });
  return { filas: salida, sin_usar: [...sinUsar].sort() };
}
