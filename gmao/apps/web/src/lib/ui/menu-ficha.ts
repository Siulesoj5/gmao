import { goto } from '$app/navigation';
import type { EntradaMenu } from './menu.svelte.ts';
import { copiar } from './portapapeles.ts';

/**
 * El principio del clic derecho de cualquier cosa con ficha propia: su nombre, abrirla, abrirla en otra pestaña y
 * copiar su enlace. `ruta` ya viene de resolve(). Lo propio de cada cosa se añade detrás.
 */
export function menuFicha(titulo: string, ruta: string, resto: EntradaMenu[] = []): EntradaMenu[] {
  return [
    { titulo },
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- la ruta llega ya resuelta
    { texto: 'Abrir', icono: 'arrow-right', hacer: () => goto(ruta) },
    {
      texto: 'Abrir en una pestaña nueva',
      icono: 'external-link',
      hacer: () => window.open(ruta, '_blank', 'noopener'),
    },
    'raya',
    ...resto,
    'raya',
    {
      texto: 'Copiar el enlace',
      icono: 'link',
      hacer: () => copiar(new URL(ruta, location.origin).href, 'Enlace copiado'),
    },
  ];
}
