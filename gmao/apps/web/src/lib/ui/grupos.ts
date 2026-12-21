import type { EntradaMenu } from './menu.svelte.ts';

/**
 * El clic derecho en la cabecera de un grupo plegable: plegar o desplegar ese grupo, o todos los de la pantalla. Para
 * todos se pulsan las cabeceras que estén al revés, así cada lista guarda sus grupos plegados como siempre.
 */
const cabeceras = (desde: HTMLElement | undefined, abiertas: boolean) =>
  [...(desde?.closest('main') ?? document).querySelectorAll<HTMLButtonElement>('.grupo > .barra > .cabeza')].filter(
    (b) => !b.disabled && b.getAttribute('aria-expanded') === String(abiertas),
  );

export function menuGrupo(barra: HTMLElement | undefined, plegado: boolean, alternar: () => void): EntradaMenu[] {
  const abiertas = cabeceras(barra, true).length;
  const cerradas = cabeceras(barra, false).length;
  return [
    {
      texto: plegado ? 'Desplegar este grupo' : 'Plegar este grupo',
      icono: plegado ? 'chevron-down' : 'chevron-right',
      hacer: alternar,
    },
    'raya',
    abiertas > 0 && {
      texto: 'Plegar todos',
      icono: 'chevrons-up-down',
      hacer: () => cabeceras(barra, true).forEach((b) => b.click()),
    },
    cerradas > 0 && {
      texto: 'Desplegar todos',
      icono: 'chevrons-up-down',
      hacer: () => cabeceras(barra, false).forEach((b) => b.click()),
    },
  ];
}
