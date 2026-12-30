import type { Respuesta } from '#lib/api/client.ts';

export type Estudio = Respuesta<'/api/estudios'>[number];
export type FichaEstudio = Respuesta<'/api/estudios/{id}'>;
export type Carta = NonNullable<FichaEstudio['principal']>;
export type Capacidad = NonNullable<FichaEstudio['capacidad']>;
type Grafico = Estudio['grafico'];

export const GRAFICOS: Record<Grafico, { nombre: string; cuando: string; valor: string; variacion?: string }> = {
  x_mr: {
    ...{ nombre: 'Medidas sueltas', cuando: 'Se mide una pieza cada vez.' },
    ...{ valor: 'Cada medida', variacion: 'Cuánto salta de una a otra' },
  },
  x_r: {
    ...{ nombre: 'Grupos pequeños', cuando: 'Se miden de 2 a 10 piezas seguidas cada vez.' },
    ...{ valor: 'Media de cada grupo', variacion: 'Diferencia entre la mayor y la menor del grupo' },
  },
  x_s: {
    ...{ nombre: 'Grupos grandes', cuando: 'Se miden hasta 25 piezas cada vez.' },
    ...{ valor: 'Media de cada grupo', variacion: 'Desviación dentro del grupo' },
  },
  p: {
    ...{ nombre: 'Parte de piezas malas', cuando: 'Se cuentan las malas, y no siempre se miran las mismas.' },
    valor: 'Malas de las que se miran',
  },
  np: {
    ...{ nombre: 'Número de piezas malas', cuando: 'Se cuentan las malas y siempre se mira el mismo número.' },
    valor: 'Piezas malas',
  },
  c: {
    ...{ nombre: 'Defectos', cuando: 'Se cuentan defectos, siempre en la misma cantidad de producto.' },
    valor: 'Defectos',
  },
  u: {
    ...{ nombre: 'Defectos por unidad', cuando: 'Se cuentan defectos, y cambia cuánto producto se mira.' },
    valor: 'Defectos por unidad',
  },
};
export const esDeMedidas = (g: Grafico) => g === 'x_mr' || g === 'x_r' || g === 'x_s';
export const llevaTamano = (g: Grafico) => g === 'x_r' || g === 'x_s' || g === 'np';

export const SENALES: Record<FichaEstudio['reglas'][number], string> = {
  fuera: 'Un punto fuera de los límites',
  nueve: 'Nueve seguidos por el mismo lado',
  seis: 'Seis seguidos subiendo o bajando',
  dos_de_tres: 'Dos de tres cerca del límite',
  cuatro_de_cinco: 'Cuatro de cinco lejos del centro',
};
export const AVISOS: Record<Capacidad['avisos'][number], string> = {
  pocos: 'Hay pocas medidas para fiarse',
  inestable: 'El proceso se ha movido: primero hay que saber por qué',
  no_normal: 'Las medidas no se reparten como se supone en este cálculo',
  dependiente: 'Cada medida se parece demasiado a la anterior',
};

/** Con las cifras que hacen falta para distinguir un valor de otro, no más. */
export const cifra = (n: number) => n.toLocaleString('es-ES', { maximumSignificantDigits: 6 });

/** Un índice de capacidad, con dos decimales, como se usan. */
export const indice = (n: number | null) =>
  n === null ? '—' : n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Lo pegado de una hoja de cálculo: una fila por punto, con coma o punto decimal. `null` si algo no es un número. */
export function leerFilas(texto: string): (number | null)[][] {
  return texto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) =>
      l.split(/[\s;]+/).map((x) => (/^[-+]?(\d+([.,]\d*)?|[.,]\d+)$/.test(x) ? Number(x.replace(',', '.')) : null)),
    );
}

/** Cuántas medidas caen en cada tramo. Los tramos, por la regla de Sturges. */
export function tramos(valores: readonly number[]): { desde: number; hasta: number; cuantos: number }[] {
  if (valores.length < 2) return [];
  const [min, max] = [Math.min(...valores), Math.max(...valores)];
  if (min === max) return [{ desde: min, hasta: max, cuantos: valores.length }];
  const n = Math.ceil(Math.log2(valores.length)) + 1;
  const ancho = (max - min) / n;
  const r = Array.from({ length: n }, (_, i) => ({ desde: min + i * ancho, hasta: min + (i + 1) * ancho, cuantos: 0 }));
  for (const v of valores) r[Math.min(n - 1, Math.floor((v - min) / ancho))]!.cuantos++;
  return r;
}

/** Si cabe: solo se dice cuando no hay nada que haga dudar de los números. */
export function veredicto(c: Capacidad, objetivo: number | null): { texto: string; tono: string } | null {
  if (c.avisos.length) return { texto: 'Todavía no se puede decir', tono: 'aviso' };
  const k = c.ppk ?? null;
  if (objetivo === null || k === null) return null;
  return k >= objetivo ? { texto: 'Llega a lo que se busca', tono: 'bien' } : { texto: 'No llega', tono: 'alerta' };
}
