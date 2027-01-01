import type { Creador, EntradaMenu } from './menu.svelte.ts';

/**
 * Los desplegables (`<select>`) de todo el programa abren el menú propio en lugar del del navegador. El campo sigue
 * siendo el de siempre: al elegir se pone su valor y se lanzan `input` y `change`, así que `bind:value` y `onchange`
 * funcionan igual. Los de varias opciones a la vez (`multiple`) se quedan como están.
 */
export const abreMenuPropio = (s: HTMLSelectElement) => !s.multiple && s.size <= 1 && !s.disabled;

/** A partir de cuántas opciones sale la casilla de buscar. */
export const OPCIONES_PARA_BUSCAR = 8;

const creadores = new WeakMap<HTMLSelectElement, () => Creador | null>();

/** Para `{@attach}`: el desplegable ofrece añadir lo que no está en la lista. */
export const conAlta =
  (creador: () => Creador | null) =>
  (s: HTMLSelectElement): (() => void) => {
    creadores.set(s, creador);
    return () => creadores.delete(s);
  };
export const creadorDe = (s: HTMLSelectElement): Creador | null => creadores.get(s)?.() ?? null;

/** En el móvil se deja el desplegable del teléfono, menos si es largo o deja añadir: ahí hace falta buscar. */
export const mejorPropioEnMovil = (s: HTMLSelectElement) => s.options.length > 12 || creadores.has(s);

/**
 * Los desplegables obligatorios que siguen en «Elige…». El navegador solo mira si el valor está vacío, y en los de
 * tablas (que guardan un id) «ninguno» vale 0.
 */
export function sinElegir(f: HTMLFormElement): HTMLSelectElement | null {
  for (const s of f.elements)
    if (s instanceof HTMLSelectElement && s.required && !s.disabled && (s.value === '' || s.value === '0')) return s;
  return null;
}

/** Pone el valor como si lo hubiera elegido la persona. */
export function ponerValor(s: HTMLSelectElement, valor: string): void {
  if (s.value === valor) return;
  s.value = valor;
  s.dispatchEvent(new Event('input', { bubbles: true }));
  s.dispatchEvent(new Event('change', { bubbles: true }));
}

/** Las opciones del menú: una por `<option>` (con los grupos como títulos) y marcada la elegida. */
export function opcionesDe(s: HTMLSelectElement): EntradaMenu[] {
  const out: EntradaMenu[] = [];
  const una = (o: HTMLOptionElement): EntradaMenu =>
    o.hidden
      ? null
      : {
          texto: o.textContent?.trim() || '—',
          otros: o.dataset.otros,
          marcada: o.selected,
          desactivada: o.disabled,
          hacer: () => ponerValor(s, o.value),
        };
  for (const hijo of s.children) {
    if (hijo instanceof HTMLOptGroupElement) {
      out.push('raya', { titulo: hijo.label });
      for (const o of hijo.children) if (o instanceof HTMLOptionElement) out.push(una(o));
    } else if (hijo instanceof HTMLOptionElement) out.push(una(hijo));
  }
  return out;
}
