import { api, type Respuesta } from '#lib/api/client.ts';

/** Leer las tablas maestras sencillas para los desplegables, y cómo se llama lo que hay en cada una. */
export type ListaMaestra = Parameters<typeof api<'GET', '/api/maestros/{lista}'>>[2]['params']['lista'];
export type TablaLeida = Respuesta<'/api/maestros/{lista}'>;
export type FilaMaestra = TablaLeida['filas'][number];

/** Qué es una fila de cada tabla, para «Añadir una habilitación que no está…». */
export const QUE_ES: Record<ListaMaestra, string> = {
  especialidades: 'una especialidad',
  familias: 'una familia',
  magnitudes: 'una magnitud',
  sintomas: 'algo que se nota',
  modos: 'un modo de fallo',
  mecanismos: 'un mecanismo',
  causas: 'una causa',
  deteccion: 'un método de detección',
  reparaciones: 'un tipo de reparación',
  riesgos: 'un riesgo',
  epis: 'un EPI',
  unidades: 'una unidad',
  inspecciones: 'un tipo de inspección',
  monedas: 'una moneda',
  modalidades_uso: 'una modalidad',
  centros_coste: 'un centro de coste',
  motivos_externalizacion: 'un motivo',
  motivos_fecha: 'un motivo',
  motivos_planificar: 'un motivo',
  tipos_actividad: 'un tipo',
  etiquetas: 'una etiqueta',
  habilitaciones: 'una habilitación',
  tipologias: 'una tipología',
  niveles_organizacion: 'un nivel',
};

/** Las tablas cuyos códigos van en minúsculas (los usa así el servidor). */
export const EN_MINUSCULAS: readonly ListaMaestra[] = ['especialidades', 'tipologias'];

/** Las tablas cuyo dato de más se puede dejar vacío: quien añade un carné o un EPI no siempre sabe su norma. */
export const DETALLE_OPCIONAL: readonly ListaMaestra[] = ['habilitaciones', 'epis'];

// Un formulario con varios desplegables de la misma tabla la pide una sola vez.
const DURACION = 10_000;
const leidas = new Map<ListaMaestra, { cuando: number; datos: Promise<TablaLeida> }>();

export function leerLista(lista: ListaMaestra): Promise<TablaLeida> {
  const l = leidas.get(lista);
  if (l && Date.now() - l.cuando < DURACION) return l.datos;
  const datos = api('GET', '/api/maestros/{lista}', { params: { lista } });
  leidas.set(lista, { cuando: Date.now(), datos });
  datos.catch(() => leidas.delete(lista));
  return datos;
}

/** Tras cambiar una tabla: la próxima lectura va al servidor. */
export const olvidarLista = (lista: ListaMaestra): boolean => leidas.delete(lista);

/**
 * Lo que se propone al escribir el dato de más (norma, grupo, unidad…): lo ya usado en la tabla. En las magnitudes,
 * también los símbolos de la tabla de unidades. En las unidades nada, porque dos no comparten símbolo.
 */
export async function detallesDe(
  lista: ListaMaestra,
  filas: readonly { detalle?: string | null }[],
): Promise<string[]> {
  if (lista === 'unidades') return [];
  const de = (l: readonly { detalle?: string | null }[]) => l.map((f) => f.detalle ?? '').filter(Boolean);
  const unidades = lista === 'magnitudes' ? de((await leerLista('unidades')).filas) : [];
  return [...new Set([...de(filas), ...unidades])];
}
