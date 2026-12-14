// Tema de la pantalla: oscuro (por defecto) o claro. Se recuerda en este navegador (localStorage).

export type Tema = 'claro' | 'oscuro';
const KEY = 'tema';

export function leerTema(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): Tema {
  try {
    return storage?.getItem(KEY) === 'claro' ? 'claro' : 'oscuro';
  } catch {
    return 'oscuro';
  }
}

/** Pone el tema en <html data-theme> y lo recuerda. */
export function aplicarTema(
  tema: Tema,
  root: HTMLElement = document.documentElement,
  storage: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage,
): void {
  root.dataset.theme = tema === 'oscuro' ? 'dark' : 'light';
  try {
    storage?.setItem(KEY, tema);
  } catch {
    // Sin almacenamiento: vale solo hasta recargar.
  }
}

/** El otro tema: el botón cambia de uno a otro. */
export const siguienteTema = (t: Tema): Tema => (t === 'oscuro' ? 'claro' : 'oscuro');

/** Lo que dice el botón a quien no ve el icono (lector de pantalla, al pasar por encima). */
export const ETIQUETA_TEMA: Record<Tema, string> = {
  oscuro: 'Cambiar a tema claro',
  claro: 'Cambiar a tema oscuro',
};
