import type { Esquema } from '#lib/api/client.ts';
import type { Paso } from './pasos.ts';

export type Tabla = NonNullable<Esquema<'Paso'>['tabla']>;
export type Fila = Esquema<'FilaPaso'>;
type Casilla = Fila['casillas'][number];

const llena = (x: Casilla) => (x.valor ?? null) !== null || Boolean(x.texto);

/** Las filas que se enseñan: las de la gama con lo que ya tengan o, si las pone quien la rellena, las suyas. */
export function filasDe(t: Pick<Paso, 'tabla' | 'filas'>): Fila[] {
  const puntos = t.tabla?.puntos ?? [];
  if (puntos.length)
    return puntos.map((p) => t.filas.find((f) => f.fila === p.id) ?? { fila: p.id, punto: p.texto, casillas: [] });
  return t.filas.length ? t.filas : [{ fila: null, punto: '', casillas: [] }];
}

/** Las filas con una casilla cambiada. */
export const conCasilla = (filas: readonly Fila[], i: number, casilla: Casilla): Fila[] =>
  filas.map((f, n) =>
    n === i ? { ...f, casillas: [...f.casillas.filter((x) => x.columna !== casilla.columna), casilla] } : f,
  );

/** Lo que se manda: solo lo escrito. */
export const aGuardar = (filas: readonly Fila[]): Fila[] =>
  filas
    .map(({ fila, punto, casillas }) => ({
      ...{ fila, punto: punto.trim() },
      casillas: casillas
        .filter(llena)
        .map(({ columna, valor, texto }) => ({ columna, valor: valor ?? null, texto: texto ?? '' }))
        .sort((a, b) => a.columna - b.columna),
    }))
    .filter((f) => f.casillas.length || (f.fila === null && f.punto));

/** ¿Está mal lo de esta casilla? La misma cuenta que hace el servidor. */
export function estaMal(c: Tabla['columnas'][number], x: Casilla | undefined): boolean {
  if (!x) return false;
  if (c.tipo === 'bien') return x.texto === 'Mal';
  const v = x.valor ?? null;
  return (
    c.tipo === 'numero' && v !== null && ((c.minimo !== null && v < c.minimo) || (c.maximo !== null && v > c.maximo))
  );
}

/** Cómo queda el paso con estas filas: sin hacer mientras falte algo que se mide o se marca. */
export function resultadoTabla(tabla: Tabla, filas: readonly Fila[]): Paso['resultado'] {
  const puestas = aGuardar(filas);
  const obligatorias = tabla.columnas.filter((c) => c.tipo !== 'texto');
  const entera = puestas.every((f) => f.punto && obligatorias.every((c) => f.casillas.some((x) => x.columna === c.id)));
  if (!entera || puestas.length < Math.max(1, tabla.puntos.length)) return '';
  const mal = puestas.some((f) =>
    obligatorias.some((c) =>
      estaMal(
        c,
        f.casillas.find((x) => x.columna === c.id),
      ),
    ),
  );
  return mal ? 'mal' : 'ok';
}
