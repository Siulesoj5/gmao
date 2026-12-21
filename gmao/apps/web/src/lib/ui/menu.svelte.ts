import type { NombreIcono } from '#lib/features/marco/iconos.ts';

/**
 * El menú propio de la aplicación: el del clic derecho y el de los desplegables. Una sola lista abierta a la vez (con
 * submenús), que pinta `MenuHost.svelte`.
 */
export interface OpcionMenu {
  texto: string;
  icono?: NombreIcono;
  /** A la derecha, en gris: un atajo de teclado o un dato. */
  pista?: string;
  /** Con marca: la opción elegida de un desplegable o algo que está puesto. */
  marcada?: boolean;
  peligro?: boolean;
  desactivada?: boolean;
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

interface Abierto {
  x: number;
  y: number;
  entradas: EntradaLimpia[];
  /** Ancho mínimo (el del desplegable que lo abre). */
  ancho?: number;
  /** Al cerrar, el foco vuelve aquí. */
  volver?: HTMLElement | null;
}

class Menu {
  abierto = $state<Abierto | null>(null);

  abrir(
    x: number,
    y: number,
    entradas: readonly EntradaMenu[],
    o: { ancho?: number; volver?: HTMLElement | null } = {},
  ) {
    const lista = limpiar(entradas);
    this.abierto = lista.length ? { x, y, entradas: lista, ...o } : null;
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
