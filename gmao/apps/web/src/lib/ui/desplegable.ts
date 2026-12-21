import type { EntradaMenu } from './menu.svelte.ts';

/**
 * Los desplegables (`<select>`) de todo el programa abren el menú propio en lugar del del navegador. El campo sigue
 * siendo el de siempre: al elegir se pone su valor y se lanzan `input` y `change`, así que `bind:value` y `onchange`
 * funcionan igual. Los de varias opciones a la vez (`multiple`) se quedan como están.
 */
export const abreMenuPropio = (s: HTMLSelectElement) => !s.multiple && s.size <= 1 && !s.disabled;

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
