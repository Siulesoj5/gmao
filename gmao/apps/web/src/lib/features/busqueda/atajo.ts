/** El atajo de teclado de la búsqueda: Ctrl+K, o ⌘K en un Mac. */

export const esMac = (plataforma = globalThis.navigator?.platform ?? ''): boolean =>
  /mac|iphone|ipad/i.test(plataforma);

export const teclasAtajo = (mac = esMac()): string[] => (mac ? ['⌘', 'K'] : ['Ctrl', 'K']);

type Tecla = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>;
export const esAtajo = (e: Tecla): boolean =>
  (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k';
