// Tema de la pantalla: el del sistema (por defecto), claro u oscuro. Se recuerda en este navegador (localStorage).

export type Tema = 'sistema' | 'claro' | 'oscuro';
export const TEMAS: readonly Tema[] = ['sistema', 'claro', 'oscuro'];
const KEY = 'tema';

export function leerTema(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): Tema {
  try {
    const t = storage?.getItem(KEY);
    return t === 'claro' || t === 'oscuro' ? t : 'sistema';
  } catch {
    return 'sistema';
  }
}

const sistemaOscuro = () => globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;

/** Pone el tema en <html data-theme> (el del sistema, resuelto a claro u oscuro) y lo recuerda. */
export function aplicarTema(
  tema: Tema,
  root: HTMLElement = document.documentElement,
  storage: Pick<Storage, 'setItem' | 'removeItem'> | undefined = globalThis.localStorage,
): void {
  const oscuro = tema === 'oscuro' || (tema === 'sistema' && sistemaOscuro());
  root.dataset.theme = oscuro ? 'dark' : 'light';
  try {
    if (tema === 'sistema') storage?.removeItem(KEY);
    else storage?.setItem(KEY, tema);
  } catch {
    // Sin almacenamiento: vale solo hasta recargar.
  }
}

/** El siguiente tema al pulsar el botón. */
export const siguienteTema = (t: Tema): Tema => TEMAS[(TEMAS.indexOf(t) + 1) % TEMAS.length]!;

export const NOMBRES_TEMA: Record<Tema, string> = {
  sistema: 'Tema: como el dispositivo',
  claro: 'Tema: claro',
  oscuro: 'Tema: oscuro',
};
