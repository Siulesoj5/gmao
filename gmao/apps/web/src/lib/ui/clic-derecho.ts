import type { EntradaMenu } from './menu.svelte.ts';

/**
 * El clic derecho de todo el programa: en lugar del menú del navegador sale el propio, con lo que tiene sentido donde
 * se pulsa. Primero lo de la cosa pulsada (una orden, una máquina, una persona…), que cada pantalla declara con
 * `use:menuContextual`; después lo general: enlaces, campos de texto, imágenes y texto seleccionado. Donde no hay nada
 * que hacer, no sale nada (ni el menú del navegador).
 */

const PROPIOS = new WeakMap<Element, () => EntradaMenu[]>();

/** Acción de Svelte: el menú de clic derecho de un elemento (una fila, una tarjeta…). */
export function menuContextual(nodo: HTMLElement, opciones: () => EntradaMenu[]) {
  PROPIOS.set(nodo, opciones);
  nodo.dataset.menu = '';
  return {
    update(nuevas: () => EntradaMenu[]) {
      PROPIOS.set(nodo, nuevas);
    },
    destroy() {
      PROPIOS.delete(nodo);
    },
  };
}

/** Lo propio de lo que se ha pulsado: el elemento más cercano con menú (y de los de fuera, si se quiere, nada más). */
export function opcionesPropias(t: Element): EntradaMenu[] {
  const el = t.closest('[data-menu]');
  return el ? (PROPIOS.get(el)?.() ?? []) : [];
}

export interface Acciones {
  ir: (ruta: string) => void;
  abrirAparte: (url: string) => void;
  copiar: (texto: string, hecho?: string) => void;
  /** En un campo de texto: deshacer, cortar, pegar y seleccionar todo. */
  campo: (c: HTMLInputElement | HTMLTextAreaElement, que: 'deshacer' | 'cortar' | 'copiar' | 'pegar' | 'todo') => void;
  guardarImagen: (src: string, nombre: string) => void;
  imprimir: () => void;
}

const CON_TEXTO = new Set(['text', 'search', 'email', 'url', 'tel', 'number', 'password', '']);

/** El campo de texto pulsado, si lo es (no las casillas, ni las fechas, que tienen su calendario). */
export function campoDeTexto(t: Element): HTMLInputElement | HTMLTextAreaElement | null {
  const c = t.closest('input, textarea');
  if (c instanceof HTMLTextAreaElement) return c;
  if (c instanceof HTMLInputElement && CON_TEXTO.has(c.getAttribute('type') ?? '')) return c;
  return null;
}

/** Las opciones generales según dónde se pulsa; vacío si no hay nada que hacer. */
export function opcionesGenerales(t: Element, seleccion: string, origen: string, a: Acciones): EntradaMenu[] {
  const out: EntradaMenu[] = [];
  const campo = campoDeTexto(t);
  if (campo) {
    const conSeleccion = (campo.selectionStart ?? 0) !== (campo.selectionEnd ?? 0) && campo.type !== 'password';
    const editable = !campo.readOnly && !campo.disabled;
    out.push(
      editable && { texto: 'Deshacer', icono: 'undo-2', pista: 'Ctrl+Z', hacer: () => a.campo(campo, 'deshacer') },
      'raya',
      editable && {
        texto: 'Cortar',
        icono: 'scissors',
        pista: 'Ctrl+X',
        desactivada: !conSeleccion,
        hacer: () => a.campo(campo, 'cortar'),
      },
      {
        texto: 'Copiar',
        icono: 'copy',
        pista: 'Ctrl+C',
        desactivada: !conSeleccion,
        hacer: () => a.campo(campo, 'copiar'),
      },
      editable && { texto: 'Pegar', icono: 'clipboard', pista: 'Ctrl+V', hacer: () => a.campo(campo, 'pegar') },
      'raya',
      { texto: 'Seleccionar todo', icono: 'text-select', pista: 'Ctrl+A', hacer: () => a.campo(campo, 'todo') },
    );
    return out;
  }
  const enlace = t.closest('a[href]');
  // El enlace principal de una fila con menú propio (su nombre) ya lo cubre «Abrir…» de ese menú: no se repite.
  const conMenu = enlace?.closest('[data-menu]');
  const principal = !!conMenu && conMenu.querySelector('a[href]') === enlace && !!PROPIOS.get(conMenu)?.().length;
  if (enlace instanceof HTMLAnchorElement && !principal) {
    const url = new URL(enlace.getAttribute('href') ?? '', `${origen}/`);
    const dentro = url.origin === origen;
    out.push(
      dentro &&
        !enlace.download && { texto: 'Abrir', icono: 'arrow-right', hacer: () => a.ir(url.pathname + url.search) },
      { texto: 'Abrir en una pestaña nueva', icono: 'external-link', hacer: () => a.abrirAparte(url.href) },
      { texto: 'Copiar el enlace', icono: 'link', hacer: () => a.copiar(url.href, 'Enlace copiado') },
      'raya',
    );
  }
  const img = t.closest('img, svg.qr');
  if (img instanceof HTMLImageElement) {
    const src = img.currentSrc || img.src;
    out.push(
      { texto: 'Abrir la imagen en una pestaña nueva', icono: 'external-link', hacer: () => a.abrirAparte(src) },
      { texto: 'Guardar la imagen', icono: 'download', hacer: () => a.guardarImagen(src, img.alt || 'imagen') },
      'raya',
    );
  }
  const sel = seleccion.trim();
  if (sel) out.push({ texto: 'Copiar', icono: 'copy', pista: 'Ctrl+C', hacer: () => a.copiar(sel) });
  return out;
}
