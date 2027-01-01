import type { NombreIcono } from '#lib/features/marco/iconos.ts';
import { contiene, normalizar } from './texto.ts';

/**
 * El menú propio de la aplicación: el del clic derecho y el de los desplegables. Una sola lista abierta a la vez (con
 * submenús), que pinta `MenuHost.svelte`.
 */
export interface OpcionMenu {
  texto: string;
  icono?: NombreIcono;
  /** Otros nombres por los que también se encuentra, uno en cada línea. No se ven. */
  otros?: string | undefined;
  /** A la derecha, en gris: un atajo de teclado o un dato. */
  pista?: string;
  /** Con marca: la opción elegida de un desplegable o algo que está puesto. */
  marcada?: boolean;
  peligro?: boolean;
  desactivada?: boolean;
  /** Al pie de la lista y siempre a la vista: añadir lo que falta, ir a la tabla. */
  pie?: 'crear' | 'tabla';
  hacer?: () => unknown;
  /** Un submenú (o una función que lo da al abrirlo). */
  opciones?: EntradaMenu[] | (() => EntradaMenu[]);
}

/** Un título en gris (grupos de un desplegable). */
export interface TituloMenu {
  titulo: string;
}

/** Una opción, un título, una raya ('raya') o nada (false, null…: así se pueden poner condiciones en la lista). */
export type EntradaMenu = OpcionMenu | TituloMenu | 'raya' | false | null | undefined | 0 | '';
export type EntradaLimpia = OpcionMenu | TituloMenu | 'raya';

export const esTitulo = (e: EntradaLimpia): e is TituloMenu => typeof e === 'object' && 'titulo' in e;

/** Quita los huecos y las rayas que sobran (al principio, al final o dos seguidas). */
export function limpiar(entradas: readonly EntradaMenu[]): EntradaLimpia[] {
  const out: EntradaLimpia[] = [];
  for (const e of entradas) {
    if (!e) continue;
    if (e === 'raya' && (!out.length || out.at(-1) === 'raya')) continue;
    out.push(e);
  }
  while (out.at(-1) === 'raya') out.pop();
  return out;
}

export const subopciones = (o: OpcionMenu): EntradaLimpia[] =>
  limpiar(typeof o.opciones === 'function' ? o.opciones() : (o.opciones ?? []));

/** Dar de alta desde el propio desplegable lo que no está en la lista. */
export interface Creador {
  /** Qué se añade: «una habilitación». */
  que: string;
  hacer: (texto: string) => unknown;
  /** Si la persona no puede añadirlo, qué tiene que hacer (se enseña en gris en lugar de la opción). */
  impedido?: string | undefined;
  /** Ir a la tabla de la que sale la lista. Sin él, la persona no puede verla. */
  tabla?: { texto: string; hacer: () => unknown } | undefined;
}

/** Las opciones que cumplen lo que se busca, con el título de su grupo. El grupo también cuenta para la búsqueda. */
export function filtrar(entradas: readonly EntradaLimpia[], busca: string): EntradaLimpia[] {
  if (!normalizar(busca)) return [...entradas];
  const out: EntradaLimpia[] = [];
  let titulo: TituloMenu | null = null;
  for (const e of entradas) {
    if (e === 'raya') titulo = null;
    else if (esTitulo(e)) titulo = e;
    else if (contiene(`${titulo?.titulo ?? ''} ${e.texto} ${e.otros ?? ''}`, busca)) {
      if (titulo && !out.includes(titulo)) out.push('raya', titulo);
      out.push(e);
    }
  }
  return limpiar(out);
}

/**
 * El pie de la lista: añadir lo que se ha escrito (o por qué no se puede; nada si ya hay una opción que se llama igual)
 * y el acceso a la tabla.
 */
export function entradaCrear(c: Creador, entradas: readonly EntradaLimpia[], busca: string): EntradaMenu[] {
  const t = busca.trim();
  const n = normalizar(t);
  const esta =
    n &&
    entradas.some(
      (e) =>
        e !== 'raya' && !esTitulo(e) && [e.texto, ...(e.otros?.split('\n') ?? [])].some((x) => normalizar(x) === n),
    );
  const pie: EntradaMenu[] = [];
  if (c.impedido) {
    if (t && !esta) pie.push({ texto: c.impedido, icono: 'info', desactivada: true, pie: 'crear' });
  } else if (!esta)
    pie.push({
      texto: t ? `Añadir «${t}»…` : `Añadir ${c.que} que no está…`,
      icono: 'plus',
      hacer: () => c.hacer(t),
      pie: 'crear',
    });
  if (c.tabla) pie.push({ ...c.tabla, icono: 'maestros', pie: 'tabla' });
  return pie;
}

interface Abierto {
  x: number;
  y: number;
  entradas: EntradaLimpia[];
  /** Ancho mínimo (el del desplegable que lo abre). */
  ancho?: number;
  /** Al cerrar, el foco vuelve aquí. */
  volver?: HTMLElement | null;
  /** Con una casilla para buscar arriba. */
  buscar?: boolean;
  crear?: Creador | null;
}

class Menu {
  /** Lo escrito en la casilla de buscar. */
  texto = $state('');
  abierto = $state<Abierto | null>(null);

  abrir(x: number, y: number, entradas: readonly EntradaMenu[], o: Omit<Abierto, 'x' | 'y' | 'entradas'> = {}) {
    const lista = limpiar(entradas);
    this.texto = '';
    this.abierto = lista.length || o.crear ? { x, y, entradas: lista, ...o } : null;
  }

  cerrar() {
    const v = this.abierto?.volver;
    this.abierto = null;
    v?.focus({ preventScroll: true });
  }

  async elegir(o: OpcionMenu) {
    if (o.opciones || o.desactivada) return;
    this.cerrar();
    await o.hacer?.();
  }
}

export const menu = new Menu();

/** Dónde poner una ventanita de ancho `w` y alto `h` junto a (x, y): siempre dentro de la pantalla. */
export function colocar(x: number, y: number, w: number, h: number, vw: number, vh: number, arriba = y) {
  const left = Math.max(8, Math.min(x, vw - w - 8));
  // Si no cabe debajo y encima sí, encima (de `arriba`, que es el borde de arriba de lo que lo abre).
  const top = y + h > vh - 8 && arriba - h - 4 > 8 ? arriba - h - 4 : Math.min(y, vh - h - 8);
  return { left, top: Math.max(8, top) };
}
