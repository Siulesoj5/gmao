/**
 * Ordenar y filtrar una lista desde la cabecera de cada columna: lo que se calcula, sin Svelte, para probarlo solo. El
 * estado (qué orden y qué filtros hay puestos) está en `columnas.svelte.ts`.
 */
export type Valor = string | number | null | undefined;

export interface Columna<T> {
  nombre: string;
  /** Por qué se ordena; en las de número y fecha, también por qué se filtra. Los vacíos van siempre al final. */
  valor: (fila: T) => Valor;
  /** Con «texto» (lo normal) se marcan valores; con «numero» y «fecha» (AAAA-MM-DD…) se pone desde y hasta. */
  tipo?: 'texto' | 'numero' | 'fecha';
  /** Lo que se marca en el filtro, si no es el propio valor. Una fila puede tener varias. */
  etiquetas?: (fila: T) => string | readonly string[];
  /** Las etiquetas del filtro salen en el orden de `valor` (prioridad: urgente, alta…) y no por orden alfabético. */
  porValor?: boolean;
  /** Cómo se llaman los dos sentidos, si no valen los de su tipo: [ascendente, descendente]. */
  sentidos?: readonly [string, string];
  unidad?: string;
  /** Solo se ordena: la columna ya tiene su filtro en otro sitio o no tiene sentido filtrarla. */
  sinFiltro?: boolean;
}
export type Columnas<T> = Record<string, Columna<T>>;

export interface Filtro {
  /** Los valores marcados; sin ninguno, se ven todos. */
  valores?: readonly string[];
  desde?: string | number | null;
  hasta?: string | number | null;
}
export interface Orden {
  columna: string;
  desc: boolean;
}

export const VACIO = 'Sin dato';
const vacio = (v: Valor): v is null | undefined | '' => v === null || v === undefined || v === '';

/** Compara dos textos en español, sin distinguir mayúsculas y con los números por su valor (TOR-2 antes que TOR-10). */
const textos = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
const comparar = (a: string | number, b: string | number) =>
  typeof a === 'number' && typeof b === 'number' ? a - b : textos.compare(String(a), String(b));

/** Para `sort`: por la columna del orden, con los vacíos al final en los dos sentidos. */
export function comparador<T>(columnas: Columnas<T>, orden: Orden | null): (a: T, b: T) => number {
  const c = orden && columnas[orden.columna];
  if (!c) return () => 0;
  return (x, y) => {
    const [a, b] = [c.valor(x), c.valor(y)];
    if (vacio(a) || vacio(b)) return Number(vacio(a)) - Number(vacio(b));
    return orden.desc ? comparar(b, a) : comparar(a, b);
  };
}

export function etiquetasDe<T>(c: Columna<T>, fila: T): readonly string[] {
  const e = c.etiquetas ? c.etiquetas(fila) : c.valor(fila);
  const lista = Array.isArray(e) ? (e as readonly string[]) : [vacio(e as Valor) ? VACIO : String(e)];
  return lista.length ? lista : [VACIO];
}

const hayDato = (v: string | number | null | undefined) => v !== null && v !== undefined && v !== '';
export const puesto = (f: Filtro | undefined): f is Filtro =>
  !!f && (!!f.valores?.length || hayDato(f.desde) || hayDato(f.hasta));

/** Si una fila pasa el filtro de una columna. Con desde o hasta puestos, las filas sin dato no pasan. */
export function pasa<T>(c: Columna<T>, f: Filtro | undefined, fila: T): boolean {
  if (!puesto(f)) return true;
  if (f.valores?.length) return etiquetasDe(c, fila).some((e) => f.valores!.includes(e));
  const v = c.valor(fila);
  if (vacio(v)) return false;
  // De los sellos («2026-12-07 17:43:51») cuenta solo el día, para que «hasta» incluya el día entero.
  const dato = c.tipo === 'fecha' ? String(v).slice(0, 10) : v;
  return (!hayDato(f.desde) || dato >= f.desde!) && (!hayDato(f.hasta) || dato <= f.hasta!);
}

/** Las filas que pasan todos los filtros (menos el de `salvo`, para contar las opciones de esa columna). */
export const filtrar = <T>(
  columnas: Columnas<T>,
  filtros: Readonly<Record<string, Filtro>>,
  filas: readonly T[],
  salvo = '',
): T[] => {
  const puestos = Object.entries(filtros).filter(([k, f]) => k !== salvo && columnas[k] && puesto(f));
  return filas.filter((x) => puestos.every(([k, f]) => pasa(columnas[k]!, f, x)));
};

/** Las opciones del filtro de una columna y cuántas filas tiene cada una. Las marcadas salen aunque no quede ninguna. */
export function opciones<T>(c: Columna<T>, filas: readonly T[], marcadas: readonly string[] = []) {
  const cuenta = new Map<string, { n: number; valor: Valor }>();
  for (const x of filas)
    for (const e of etiquetasDe(c, x)) {
      const o = cuenta.get(e);
      if (o) o.n++;
      else cuenta.set(e, { n: 1, valor: c.porValor ? c.valor(x) : e });
    }
  for (const e of marcadas) if (!cuenta.has(e)) cuenta.set(e, { n: 0, valor: c.porValor ? null : e });
  return [...cuenta.entries()]
    .map(([texto, o]) => ({ texto, n: o.n, valor: texto === VACIO ? null : o.valor }))
    .sort((a, b) =>
      vacio(a.valor) || vacio(b.valor) ? Number(vacio(a.valor)) - Number(vacio(b.valor)) : comparar(a.valor, b.valor),
    )
    .map(({ texto, n }) => ({ texto, n }));
}

/** Cómo se llama ordenar en cada sentido. */
export const sentidos = <T>(c: Columna<T>): readonly [string, string] =>
  c.sentidos ??
  (c.tipo === 'numero'
    ? ['De menor a mayor', 'De mayor a menor']
    : c.tipo === 'fecha'
      ? ['Más antigua primero', 'Más reciente primero']
      : ['De la A a la Z', 'De la Z a la A']);

/** El filtro puesto, en corto: «A, B», «A, B y 3 más», «desde 2.000 h», «del 1/12/2026 al 15/12/2026». */
export function resumenFiltro<T>(c: Columna<T>, f: Filtro): string {
  if (f.valores?.length) {
    const [a, b, ...resto] = f.valores;
    return [a, b].filter(Boolean).join(', ') + (resto.length ? ` y ${resto.length} más` : '');
  }
  const ver = (v: string | number) =>
    typeof v === 'number'
      ? `${v.toLocaleString('es-ES')}${c.unidad ? ` ${c.unidad}` : ''}`
      : v.split('-').reverse().map(Number).join('/');
  const [d, h] = [f.desde, f.hasta];
  if (hayDato(d) && hayDato(h)) return c.tipo === 'fecha' ? `del ${ver(d!)} al ${ver(h!)}` : `${ver(d!)} a ${ver(h!)}`;
  return hayDato(d) ? `desde ${ver(d!)}` : `hasta ${ver(h!)}`;
}
