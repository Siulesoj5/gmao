<script lang="ts">
  import { abreMenuPropio, opcionesDe } from './desplegable.ts';
  import { menu } from './menu.svelte.ts';

  /**
   * Todos los desplegables del programa abren el menú propio, con el ratón y con el teclado (Intro, espacio o Alt+↓).
   * En las pantallas táctiles se deja el del móvil, que es más cómodo con el dedo.
   */
  const tactil = () => matchMedia('(pointer: coarse)').matches;

  function abrir(s: HTMLSelectElement) {
    const r = s.getBoundingClientRect();
    s.focus({ preventScroll: true });
    menu.abrir(r.left, r.bottom + 4, opcionesDe(s), { ancho: r.width, volver: s });
  }

  function onmousedown(e: MouseEvent) {
    const s = (e.target as Element | null)?.closest?.('select');
    if (!(s instanceof HTMLSelectElement) || e.button !== 0 || !abreMenuPropio(s) || tactil()) return;
    e.preventDefault();
    if (menu.abierto?.volver === s) return menu.cerrar();
    abrir(s);
  }

  function onkeydown(e: KeyboardEvent) {
    const s = e.target;
    if (!(s instanceof HTMLSelectElement) || !abreMenuPropio(s) || tactil()) return;
    if (e.key === 'Enter' || e.key === ' ' || (e.altKey && e.key === 'ArrowDown') || e.key === 'F4') {
      e.preventDefault();
      abrir(s);
    }
  }
</script>

<svelte:document {onmousedown} {onkeydown} />
