import { pushState } from '$app/navigation';
import { page } from '$app/state';

/**
 * Abrir un formulario en lugar de la lista, como una página más: el botón «atrás» del navegador vuelve a la lista.
 * Al recargar se vuelve a la lista, porque lo escrito ya se ha perdido.
 */
export class PaginaAlta {
  readonly #nombre: string;
  /** Se ha llegado con el formulario ya abierto (un enlace de otra pantalla): no hay entrada del historial que quitar. */
  #directa = $state(false);
  constructor(nombre: string, directa = false) {
    this.#nombre = nombre;
    this.#directa = directa;
  }
  get abierta(): boolean {
    return this.#directa || page.state.alta === this.#nombre;
  }
  abrir(): void {
    if (this.abierta) return;
    pushState('', { ...page.state, alta: this.#nombre });
    scrollTo(0, 0);
  }
  cerrar(): void {
    if (this.#directa) this.#directa = false;
    else if (this.abierta) history.back();
  }
}
