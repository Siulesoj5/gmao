import { fail } from '../../../shared/errors.ts';
import { optionalInteger, optionalNumber, optionalText } from '../../../shared/http.ts';
import type { Columna, Tabla } from '../../gamas/domain/tabla.ts';
import type { ResultadoTarea } from './trabajo.ts';

export interface Casilla {
  fila: number;
  punto: string;
  columna: number;
  nombre: string;
  unidad: string;
  minimo: number | null;
  maximo: number | null;
  valor: number | null;
  texto: string;
  mal: 0 | 1;
}

/** Lo escrito en una casilla, o null si está vacía. Fuera de [mínimo, máximo] está mal; un límite que falta no cuenta. */
function leerCasilla(c: Columna, v: Record<string, unknown>): Pick<Casilla, 'valor' | 'texto' | 'mal'> | null {
  if (c.tipo === 'numero') {
    const valor = optionalNumber(v.valor, c.texto, -1e9, 1e9);
    if (valor === null) return null;
    const fuera = (c.minimo !== null && valor < c.minimo) || (c.maximo !== null && valor > c.maximo);
    return { valor, texto: '', mal: fuera ? 1 : 0 };
  }
  const texto = optionalText(v.texto, 300);
  if (!texto) return null;
  if (c.tipo === 'bien' && texto !== 'Bien' && texto !== 'Mal') fail(400, `En «${c.texto}» se marca Bien o Mal`);
  return { valor: null, texto, mal: c.tipo === 'bien' && texto === 'Mal' ? 1 : 0 };
}

/**
 * Las casillas de una tabla y cómo queda el paso. Se puede guardar a medias: mientras falta alguna en la que se mide o
 * se marca, el paso sigue sin hacer. Las de escribir pueden quedarse vacías. Con una mal, el paso está mal.
 */
export function leerFilas(t: Tabla, v: unknown): { casillas: Casilla[]; resultado: ResultadoTarea } {
  const filas = (Array.isArray(v) ? v : []) as Record<string, unknown>[];
  if (filas.length > 40) fail(400, 'Como mucho, 40 filas');
  const fijas = t.puntos.length > 0;
  const casillas: Casilla[] = [];
  const vistas = new Set<number>();
  let enteras = 0;
  let escritas = 0;
  for (const [i, f] of filas.entries()) {
    const fila = fijas ? (optionalInteger(f.fila, 'Fila', 1, 1_000_000) ?? 0) : i + 1;
    const punto = fijas ? t.puntos.find((p) => p.id === fila)?.texto : optionalText(f.punto, 80);
    if (punto === undefined || vistas.has(fila)) fail(400, 'Esa fila no es de la tabla');
    vistas.add(fila);
    const puesto = (Array.isArray(f.casillas) ? f.casillas : []) as Record<string, unknown>[];
    if (puesto.some((x) => !t.columnas.some((c) => c.id === x.columna))) fail(400, 'Esa columna no es de la tabla');
    const suyas = t.columnas.flatMap((c) => {
      const leida = leerCasilla(c, puesto.find((x) => x.columna === c.id) ?? {});
      if (!leida) return [];
      const { id, texto: nombre, unidad, minimo, maximo } = c;
      return [{ ...{ fila, punto, columna: id, nombre, unidad, minimo, maximo }, ...leida }];
    });
    if (!suyas.length && (fijas || !punto)) continue;
    if (!punto) fail(400, 'Di de qué es cada fila');
    if (!suyas.length) fail(400, `Falta lo de «${punto}»`);
    escritas++;
    if (t.columnas.every((c) => c.tipo === 'texto' || suyas.some((x) => x.columna === c.id))) enteras++;
    casillas.push(...suyas);
  }
  const puntos = casillas
    .filter((x, i) => i === 0 || x.fila !== casillas[i - 1]!.fila)
    .map((x) => x.punto.toLowerCase());
  if (new Set(puntos).size !== puntos.length) fail(400, 'Hay dos filas con el mismo nombre');
  const hecha = enteras === (fijas ? t.puntos.length : escritas) && enteras > 0;
  return { casillas, resultado: !hecha ? '' : casillas.some((x) => x.mal) ? 'mal' : 'ok' };
}
