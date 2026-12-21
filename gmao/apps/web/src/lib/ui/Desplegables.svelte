<script lang="ts">
  import {
    abreMenuPropio,
    creadorDe,
    mejorPropioEnMovil,
    opcionesDe,
    OPCIONES_PARA_BUSCAR,
    sinElegir,
  } from './desplegable.ts';
  import { menu } from './menu.svelte.ts';

  /**
   * Todos los desplegables del programa abren el menú propio, con el ratón y con el teclado (Intro, espacio o Alt+↓).
   * Los largos llevan una casilla para buscar, y los de tablas maestras, la opción de añadir lo que falte.
   * En las pantallas táctiles se deja el del móvil en los cortos, que es más cómodo con el dedo.
   */
  const tactil = () => matchMedia('(pointer: coarse)').matches;
  const deja = (s: HTMLSelectElement) => !abreMenuPropio(s) || (tactil() && !mejorPropioEnMovil(s));

  function abrir(s: HTMLSelectElement) {
    const r = s.getBoundingClientRect();
    s.focus({ preventScroll: true });
    menu.abrir(r.left, r.bottom + 4, opcionesDe(s), {
      ancho: r.width,
      volver: s,
      buscar: s.options.length >= OPCIONES_PARA_BUSCAR || creadorDe(s) !== null,
      crear: creadorDe(s),
    });
  }

  function onmousedown(e: MouseEvent) {
    const s = (e.target as Element | null)?.closest?.('select');
    if (!(s instanceof HTMLSelectElement) || e.button !== 0 || deja(s)) return;
    e.preventDefault();
    if (menu.abierto?.volver === s) return menu.cerrar();
    abrir(s);
  }

  function onkeydown(e: KeyboardEvent) {
    const s = e.target;
    if (!(s instanceof HTMLSelectElement) || deja(s)) return;
    if (e.key === 'Enter' || e.key === ' ' || (e.altKey && e.key === 'ArrowDown') || e.key === 'F4') {
      e.preventDefault();
      abrir(s);
    }
  }

  // Con el dedo se abre al levantarlo (si no se estaba desplazando la página), antes de que lo haga el teléfono.
  let toque = { x: 0, y: 0 };
  function ontouchstart(e: TouchEvent) {
    const t = e.touches[0];
    if (t) toque = { x: t.clientX, y: t.clientY };
  }
  function ontouchend(e: TouchEvent) {
    const s = (e.target as Element | null)?.closest?.('select');
    const t = e.changedTouches[0];
    if (!(s instanceof HTMLSelectElement) || !t || deja(s)) return;
    if (Math.hypot(t.clientX - toque.x, t.clientY - toque.y) > 10) return;
    e.preventDefault();
    if (menu.abierto?.volver === s) menu.cerrar();
    else abrir(s);
  }

  // Un desplegable obligatorio en «Elige…» no deja enviar el formulario, y dice cuál es.
  function onsubmitcapture(e: SubmitEvent) {
    const s = e.target instanceof HTMLFormElement ? sinElegir(e.target) : null;
    if (!s) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    s.setCustomValidity('Elige una opción de la lista');
    s.reportValidity();
    // Se quita en cuanto se ha enseñado: si no, al rellenarlo por programa seguiría sin dejar enviar.
    setTimeout(() => s.setCustomValidity(''));
  }
</script>

<svelte:document {onmousedown} {onkeydown} {ontouchstart} {ontouchend} {onsubmitcapture} />
