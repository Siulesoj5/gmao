<script lang="ts">
  import { goto } from '$app/navigation';
  import { campoDeTexto, opcionesGenerales, opcionesPropias, type Acciones } from './clic-derecho.ts';
  import { menu } from './menu.svelte.ts';
  import { copiar } from './portapapeles.ts';
  import { avisos } from './toast.svelte.ts';

  /**
   * El clic derecho de todo el programa (ver clic-derecho.ts). Nunca sale el menú del navegador: donde no hay nada que
   * hacer, el clic derecho no hace nada. En las pantallas táctiles (pulsación larga) se deja el del móvil, que sirve
   * para seleccionar texto.
   */
  /** Cambia el texto de un campo como si se hubiera escrito, para que Svelte (bind:value) se entere. */
  function escribir(c: HTMLInputElement | HTMLTextAreaElement, texto: string) {
    c.focus();
    if (!document.execCommand('insertText', false, texto)) {
      c.setRangeText(texto, c.selectionStart ?? c.value.length, c.selectionEnd ?? c.value.length, 'end');
      c.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }

  const acciones: Acciones = {
    // eslint-disable-next-line svelte/no-navigation-without-resolve -- es la dirección de un enlace que ya está en la página
    ir: (r) => void goto(r),
    abrirAparte: (u) => window.open(u, '_blank', 'noopener'),
    copiar: (t, h) => void copiar(t, h),
    imprimir: () => window.print(),
    guardarImagen: (src, nombre) => {
      const a = document.createElement('a');
      a.href = src;
      a.download = nombre;
      a.click();
    },
    campo: (c, que) => {
      const elegido = c.value.slice(c.selectionStart ?? 0, c.selectionEnd ?? 0);
      if (que === 'todo') {
        c.focus();
        c.select();
      } else if (que === 'deshacer') {
        c.focus();
        document.execCommand('undo');
      } else if (que === 'copiar') void copiar(elegido);
      else if (que === 'cortar') {
        void copiar(elegido, 'Cortado');
        escribir(c, '');
      } else
        navigator.clipboard.readText().then(
          (t) => escribir(c, t),
          () => avisos.error('El navegador no deja pegar desde aquí: usa Ctrl+V'),
        );
    },
  };

  const tactil = () => matchMedia('(pointer: coarse)').matches;

  /*
   * Con el dedo, una pulsación larga sobre algo con menú propio (una orden, una máquina…) abre ese menú; en lo demás se
   * deja el del móvil, que sirve para seleccionar y copiar texto. Android lanza `contextmenu` al mantener pulsado; el
   * iPhone no, así que se cuenta el tiempo a mano.
   */
  let espera = 0;
  let inicio = { x: 0, y: 0 };
  let recienAbierto = false;
  function abrirPropio(t: Element, x: number, y: number): boolean {
    const propias = opcionesPropias(t);
    if (!propias.length) return false;
    menu.abrir(x, y, propias);
    // Hasta que se levante el dedo (y un momento después), el toque no cuenta como pulsar lo de debajo.
    recienAbierto = true;
    return true;
  }
  function onpointerdown(e: PointerEvent) {
    clearTimeout(espera);
    if (e.pointerType !== 'touch' || !(e.target instanceof Element) || !e.target.closest('[data-menu]')) return;
    const t = e.target;
    inicio = { x: e.clientX, y: e.clientY };
    espera = window.setTimeout(() => abrirPropio(t, inicio.x, inicio.y) && navigator.vibrate?.(10), 500);
  }
  function onpointermove(e: PointerEvent) {
    if (espera && Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) > 10) clearTimeout(espera);
  }
  function soltar() {
    clearTimeout(espera);
    if (recienAbierto) setTimeout(() => (recienAbierto = false), 400);
  }
  // Al levantar el dedo tras abrir el menú, no se pulsa lo que quede debajo (ni la opción del menú que cae ahí).
  function onclick(e: MouseEvent) {
    if (recienAbierto) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  function oncontextmenu(e: MouseEvent) {
    if (tactil()) {
      const t = e.target instanceof Element ? e.target : null;
      if (recienAbierto || (t?.closest('[data-menu]') && abrirPropio(t, e.clientX, e.clientY))) {
        clearTimeout(espera);
        e.preventDefault();
      }
      return;
    }
    e.preventDefault();
    const t = e.target instanceof Element ? e.target : null;
    if (!t || t.closest('.menu-propio, .calendario-propio')) return;
    const seleccion = campoDeTexto(t) ? '' : String(getSelection() ?? '');
    const propias = opcionesPropias(t);
    const generales = opcionesGenerales(t, seleccion, location.origin, acciones);
    menu.abrir(e.clientX, e.clientY, [...propias, 'raya', ...generales]);
  }
</script>

<svelte:document
  {oncontextmenu}
  {onpointerdown}
  {onpointermove}
  onpointerup={soltar}
  onpointercancel={soltar}
  onclickcapture={onclick}
/>
