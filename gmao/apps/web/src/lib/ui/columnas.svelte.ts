import { comparador, filtrar, puesto, type Columnas, type Filtro, type Orden } from './columnas.ts';
import { Recordado } from './recordar.svelte.ts';

/**
 * Los filtros de cada lista mientras la aplicación está abierta: al abrir una ficha y volver atrás siguen puestos, pero
 * al entrar otro día no hay filtros olvidados. El orden sí se recuerda en el navegador.
 */
const filtrosAbiertos: Record<string, Record<string, Filtro> | undefined> = {};

/** El orden y los filtros por columna de una lista. Se pintan con CabeceraColumna y FiltrosColumnas. */
export class ListaColumnas<T> {
  readonly columnas: Columnas<T>;
  #clave: string;
  #recordado: Recordado<string>;
  #filtros = $state.raw<Record<string, Filtro>>({});
  /** La columna con el menú abierto y dónde va. */
  abierto = $state.raw<{ columna: string; x: number; y: number; volver: HTMLElement | null } | null>(null);

  constructor(clave: string, columnas: Columnas<T>) {
    this.#clave = clave;
    this.columnas = columnas;
    const validos = Object.keys(columnas).flatMap((c) => [`${c}|asc`, `${c}|desc`]);
    this.#recordado = new Recordado(`columnas.${clave}`, '', validos);
    this.#filtros = filtrosAbiertos[clave] ?? {};
  }

  get orden(): Orden | null {
    const [columna, sentido] = this.#recordado.valor.split('|');
    return columna ? { columna, desc: sentido === 'desc' } : null;
  }

  ordenarPor(columna: string, desc: boolean) {
    this.#recordado.poner(`${columna}|${desc ? 'desc' : 'asc'}`);
  }

  quitarOrden() {
    this.#recordado.poner('');
  }

  /** Al pulsar el nombre: ordena, después al revés y después como estaba. Los números empiezan por el mayor. */
  alternar(columna: string) {
    const primero = this.columnas[columna]?.tipo === 'numero';
    const o = this.orden;
    if (o?.columna !== columna) this.ordenarPor(columna, primero);
    else if (o.desc === primero) this.ordenarPor(columna, !primero);
    else this.quitarOrden();
  }

  filtro(columna: string): Filtro {
    return this.#filtros[columna] ?? {};
  }

  filtrada(columna: string): boolean {
    return puesto(this.#filtros[columna]);
  }

  /** Las columnas con filtro puesto. */
  get filtradas(): string[] {
    return Object.keys(this.columnas).filter((c) => this.filtrada(c));
  }

  filtrarPor(columna: string, f: Filtro) {
    this.#filtros = { ...this.#filtros, [columna]: f };
    filtrosAbiertos[this.#clave] = this.#filtros;
  }

  marcar(columna: string, valor: string, si: boolean) {
    const otros = (this.filtro(columna).valores ?? []).filter((v) => v !== valor);
    this.filtrarPor(columna, { valores: si ? [...otros, valor] : otros });
  }

  quitarFiltros() {
    this.#filtros = {};
    filtrosAbiertos[this.#clave] = undefined;
  }

  filtrar(filas: readonly T[], salvo = ''): T[] {
    return filtrar(this.columnas, this.#filtros, filas, salvo);
  }

  get comparar(): (a: T, b: T) => number {
    return comparador(this.columnas, this.orden);
  }

  /** Sin orden puesto, las filas se quedan como llegan. */
  ordenar<U extends T>(filas: readonly U[]): U[] {
    return filas.toSorted(this.comparar);
  }

  /** Para `aria-sort` de la cabecera. */
  sentido(columna: string): 'ascending' | 'descending' | undefined {
    const o = this.orden;
    return o?.columna === columna ? (o.desc ? 'descending' : 'ascending') : undefined;
  }

  abrir(columna: string, boton: HTMLElement) {
    const r = boton.getBoundingClientRect();
    this.abierto = { columna, x: r.left, y: r.bottom + 6, volver: boton };
  }

  cerrar(enfocar = true) {
    if (enfocar) this.abierto?.volver?.focus({ preventScroll: true });
    this.abierto = null;
  }
}
