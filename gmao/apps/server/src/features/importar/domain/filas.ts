import { fail } from '../../../shared/errors.ts';
import { normalizar } from '../../maestros/domain/normalizar.ts';

/**
 * Cargar muchas máquinas o repuestos de una vez desde una hoja de cálculo. La pantalla lee el archivo (CSV o Excel) y
 * manda las filas ya separadas en columnas; aquí se valida cada fila con las mismas reglas que el formulario. O entran
 * todas las filas o ninguna, para no dejar media carga hecha.
 *
 * Las columnas que en el formulario son un desplegable (ubicación, clase de equipo, familia, proveedor) se escriben
 * con su nombre o su código, y tienen que existir: así una carga no crea ubicaciones nuevas con nombres casi iguales.
 */

export const MAX_FILAS = 1000;

/** Las filas que llegan: objetos con texto o números. */
export function leerFilas(v: unknown): Record<string, unknown>[] {
  if (!Array.isArray(v) || v.length === 0) fail(400, 'No hay filas que cargar');
  if (v.length > MAX_FILAS) fail(400, `Como mucho ${MAX_FILAS} filas de una vez`);
  if (v.some((f) => !f || typeof f !== 'object' || Array.isArray(f))) fail(400, 'Filas no válidas');
  return v as Record<string, unknown>[];
}

export interface Opcion {
  id: number | string;
  nombre: string;
  /** Código, si lo tiene (se compara sin mayúsculas). */
  codigo?: string;
  /** Ruta completa, para las ubicaciones: «Nave 1 › Zona de mecanizado». */
  ruta?: string;
  /** Otras formas de llamarlo, cada una en una línea. */
  otros?: string | null;
}

/**
 * Busca el valor de una columna de desplegable entre las opciones: por código, por ruta completa o por nombre (sin
 * tildes, mayúsculas ni signos). Vacío: null. Si no está, o hay dos que se llaman igual, devuelve el error para la fila.
 */
export function buscarOpcion(
  valor: unknown,
  opciones: readonly Opcion[],
  que: string,
): { id: number | string | null; error?: string } {
  const texto = typeof valor === 'number' ? String(valor) : typeof valor === 'string' ? valor.trim() : '';
  if (!texto) return { id: null };
  const n = normalizar(texto);
  const porCodigo = opciones.find((o) => o.codigo !== undefined && o.codigo.toUpperCase() === texto.toUpperCase());
  if (porCodigo) return { id: porCodigo.id };
  const porRuta = opciones.filter((o) => o.ruta !== undefined && normalizar(o.ruta) === n);
  if (porRuta.length === 1) return { id: porRuta[0]!.id };
  const porNombre = opciones.filter((o) => normalizar(o.nombre) === n);
  if (porNombre.length === 1) return { id: porNombre[0]!.id };
  if (porNombre.length > 1) return { id: null, error: `Hay varias ${que} «${texto}»: escribe la ruta completa` };
  const porOtro = opciones.filter((o) => o.otros?.split('\n').some((x) => normalizar(x) === n));
  if (porOtro.length === 1) return { id: porOtro[0]!.id };
  return {
    id: null,
    error: `${que.charAt(0).toUpperCase()}${que.slice(1)} «${texto}» no existe: créala antes o corrígela`,
  };
}

/** Un sí/no escrito en una celda: sí, si, x, 1, true. */
export const siNo = (v: unknown): boolean =>
  v === true ||
  v === 1 ||
  (typeof v === 'string' && ['si', 'sí', 'x', '1', 'true', 's'].includes(v.trim().toLowerCase()));

/** Un número escrito en una celda, con coma o punto decimal. Vacío: undefined (para que use el valor por defecto). */
export function numeroCelda(v: unknown): number | string | undefined {
  if (v === null || v === undefined || v === '') return undefined;
  if (typeof v === 'number') return v;
  const t = String(v).trim().replace(/\s/g, '');
  if (!t) return undefined;
  // «1.234,5» (español) o «1234.5»: si hay coma, la coma es el decimal y los puntos son miles.
  return t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
}
