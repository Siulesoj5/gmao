// La ficha breve de una persona: sale al pulsar su nombre o su círculo en cualquier pantalla. Se marca lo que se puede
// pulsar con `conFicha` (o `data-persona` en un enlace) y la pinta FichaBreve, que está una sola vez en el layout.

export interface FichaAbierta {
  id: number;
  nombre: string;
  /** Lo pulsado: la ficha se coloca al lado y el foco vuelve ahí al cerrarla. */
  ancla: HTMLElement;
}

class Ficha {
  abierta = $state.raw<FichaAbierta | null>(null);

  cerrar(devolverFoco = false): void {
    const ancla = this.abierta?.ancla;
    this.abierta = null;
    if (devolverFoco) ancla?.focus({ preventScroll: true });
  }
}

export const fichaBreve = new Ficha();

/**
 * Los atributos que hacen pulsable el nombre de una persona: `<span {...conFicha(o.asignado_id, o.asignado)}>`. Sin
 * persona (nadie asignado, una sugerencia anónima) no pone nada y se queda como texto.
 */
export function conFicha(id: number | null | undefined, nombre: string | null | undefined) {
  if (!id || !nombre) return {};
  return {
    'data-persona': id,
    'data-nombre': nombre,
    role: 'button' as const,
    tabindex: 0,
    title: nombre,
    'aria-haspopup': 'dialog' as const,
  };
}

/** Lo que suele ocupar la ficha con todos sus datos. */
const ALTO_HABITUAL = 380;

/**
 * Dónde poner la ficha: debajo de lo pulsado, o encima si abajo no cabe y arriba hay más sitio, sin salirse de la
 * pantalla. El lado no depende de lo que mida en ese momento: al llegar los datos crece, pero no salta al otro lado.
 */
export function colocarFicha(
  ancla: { left: number; top: number; bottom: number },
  ancho: number,
  pantalla: { ancho: number; alto: number },
): { left: number; top: number | null; bottom: number | null; altoMaximo: number } {
  const debajo = pantalla.alto - ancla.bottom - 14;
  const encima = ancla.top - 14;
  const abajo = debajo >= ALTO_HABITUAL || debajo >= encima;
  return {
    left: Math.max(8, Math.min(ancla.left, pantalla.ancho - ancho - 8)),
    top: abajo ? ancla.bottom + 6 : null,
    bottom: abajo ? null : pantalla.alto - ancla.top + 6,
    altoMaximo: abajo ? debajo : encima,
  };
}

/**
 * Escucha en toda la página las pulsaciones sobre nombres de personas. Va en la fase de captura para que, dentro de un
 * enlace o de una fila que se pulsa, el nombre abra la ficha y no lo de alrededor. Con Ctrl, Mayús o el botón central,
 * un enlace sigue abriéndose aparte.
 */
export function vigilarPersonas(doc: Document = document): () => void {
  const abrir = (e: Event): void => {
    const el = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-persona]') : null;
    const id = Number(el?.dataset.persona);
    if (!el || !id) return;
    e.preventDefault();
    e.stopPropagation();
    if (fichaBreve.abierta?.ancla === el) fichaBreve.cerrar();
    else fichaBreve.abierta = { id, nombre: el.dataset.nombre ?? el.textContent?.trim() ?? '', ancla: el };
  };
  const clic = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey) return;
    abrir(e);
  };
  // Intro sobre un enlace ya lanza un clic; en lo demás hay que hacerlo a mano, también con la barra.
  const tecla = (e: KeyboardEvent) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target instanceof Element && e.target.matches('span[data-persona]'))
      abrir(e);
  };
  doc.addEventListener('click', clic, true);
  doc.addEventListener('keydown', tecla, true);
  return () => {
    doc.removeEventListener('click', clic, true);
    doc.removeEventListener('keydown', tecla, true);
  };
}
