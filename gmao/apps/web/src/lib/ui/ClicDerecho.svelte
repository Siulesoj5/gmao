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

  function oncontextmenu(e: MouseEvent) {
    if (matchMedia('(pointer: coarse)').matches) return;
    e.preventDefault();
    const t = e.target instanceof Element ? e.target : null;
    if (!t || t.closest('.menu-propio, .calendario-propio')) return;
    const seleccion = campoDeTexto(t) ? '' : String(getSelection() ?? '');
    const propias = opcionesPropias(t);
    const generales = opcionesGenerales(t, seleccion, location.origin, acciones);
    menu.abrir(e.clientX, e.clientY, [...propias, 'raya', ...generales]);
  }
</script>

<svelte:document {oncontextmenu} />
