import { fail } from '../../../shared/errors.ts';
import { oneOf, optionalInteger, optionalNumber, optionalText, text } from '../../../shared/http.ts';

export const TIPOS_COLUMNA = ['numero', 'bien', 'texto'] as const;

export interface Columna {
  /** No cambia al mover la columna ni al cambiarle el nombre. */
  id: number;
  texto: string;
  /** Un número con sus límites, marcar bien o mal, o escribir. */
  tipo: (typeof TIPOS_COLUMNA)[number];
  unidad: string;
  minimo: number | null;
  maximo: number | null;
}
/** La tabla que se rellena en un paso. Sin puntos, las filas las pone quien la rellena. */
export interface Tabla {
  columnas: Columna[];
  puntos: { id: number; texto: string }[];
  /** El número más alto que se ha dado, para no volver a dar el de algo que se quitó. */
  ultimo: number;
}

export const leerTabla = (json: string): Tabla | null => (json ? (JSON.parse(json) as Tabla) : null);

const repetidos = (lista: readonly { texto: string }[]) =>
  new Set(lista.map((x) => x.texto.toLowerCase())).size !== lista.length;

/** La tabla de la tarea `n`, tal como llega del formulario, ya comprobada. Falta ver si las unidades existen. */
export function comprobarTabla(v: unknown, n: number): Tabla {
  const t = (v ?? {}) as { columnas?: unknown; puntos?: unknown; ultimo?: unknown };
  const filas = (x: unknown) => (Array.isArray(x) ? x : []) as Record<string, unknown>[];
  const columnas = filas(t.columnas).map((c) => {
    const tipo = oneOf(c.tipo ?? 'numero', TIPOS_COLUMNA, `Tipo de cada columna de la tarea ${n}`);
    const es = tipo === 'numero';
    const minimo = es ? optionalNumber(c.minimo, `Mínimo en la tabla de la tarea ${n}`, -1e9, 1e9) : null;
    const maximo = es ? optionalNumber(c.maximo, `Máximo en la tabla de la tarea ${n}`, -1e9, 1e9) : null;
    if (minimo !== null && maximo !== null && minimo > maximo)
      fail(400, `En la tabla de la tarea ${n}, un mínimo pasa de su máximo`);
    return {
      id: optionalInteger(c.id, `Columna de la tarea ${n}`, 1, 1_000_000),
      texto: text(c.texto, `el nombre de cada columna de la tarea ${n}`, 60),
      ...{ tipo, unidad: es ? optionalText(c.unidad, 20) : '', minimo, maximo },
    };
  });
  const puntos = filas(t.puntos).map((p) => ({
    id: optionalInteger(p.id, `Fila de la tarea ${n}`, 1, 1_000_000),
    texto: text(p.texto, `el nombre de cada fila de la tarea ${n}`, 80),
  }));
  if (!columnas.length || columnas.length > 6) fail(400, `La tabla de la tarea ${n} necesita entre 1 y 6 columnas`);
  if (puntos.length > 40) fail(400, `La tabla de la tarea ${n} tiene como mucho 40 filas`);
  if (columnas.every((c) => c.tipo === 'texto'))
    fail(400, `La tabla de la tarea ${n} necesita una columna en la que se mida o se marque bien o mal`);
  if (repetidos(columnas) || repetidos(puntos)) fail(400, `La tabla de la tarea ${n} tiene un nombre repetido`);
  // Conserva el número de lo que ya lo tenía y da uno nuevo a lo demás.
  const puestos = [...columnas, ...puntos].flatMap((x) => x.id ?? []);
  if (new Set(puestos).size !== puestos.length) fail(400, `La tabla de la tarea ${n} tiene un número repetido`);
  let ultimo = Math.max(optionalInteger(t.ultimo, `Tabla de la tarea ${n}`, 0, 1_000_000) ?? 0, ...puestos);
  const numerar = <T extends { id: number | null }>(x: T) => ({ ...x, id: x.id ?? ++ultimo });
  return { columnas: columnas.map(numerar), puntos: puntos.map(numerar), ultimo };
}
