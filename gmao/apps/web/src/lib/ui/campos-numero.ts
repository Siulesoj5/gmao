/**
 * Campos de número con los botones − y + de la aplicación en vez de las flechas del navegador.
 *
 * Los botones no son elementos aparte: se dibujan dentro del propio campo (iconos de fondo en app.css) y aquí se
 * mira en qué parte del campo cae la pulsación. Así vale para todos los `<input type="number">` sin tocar cada
 * formulario ni mover nodos que maneja Svelte. En medio se escribe el número a mano; con las flechas del teclado
 * sube y baja como siempre; si se mantiene pulsado − o +, se repite cada vez más deprisa.
 */

/** Ancho, en píxeles, de cada botón dentro del campo (igual que el relleno lateral de app.css). */
export const ANCHO_BOTON = 30;

/** En qué parte del campo cae una pulsación: −1 el botón de restar, 1 el de sumar y 0 la zona de escribir. */
export function zonaDe(x: number, ancho: number): -1 | 0 | 1 {
  if (ancho < ANCHO_BOTON * 3) return 0;
  if (x >= 0 && x < ANCHO_BOTON) return -1;
  if (x > ancho - ANCHO_BOTON && x <= ancho) return 1;
  return 0;
}

function decimales(n: number): number {
  const t = String(n);
  const e = t.indexOf('e-');
  if (e >= 0) return Number(t.slice(e + 2));
  const p = t.indexOf('.');
  return p < 0 ? 0 : t.length - p - 1;
}

/**
 * El valor tras un paso hacia arriba (dir 1) o hacia abajo (dir −1), como texto para el campo. Respeta el mínimo, el
 * máximo y el paso del campo («any» o sin paso cuenta como 1). Un campo vacío empieza en 0, o en el mínimo si 0 no
 * cabe. Se redondea a los decimales del paso o del valor para no arrastrar errores de coma flotante (0,1 + 0,2).
 */
export function pasoSiguiente(
  valor: string,
  { min, max, step }: { min?: string; max?: string; step?: string },
  dir: 1 | -1,
): string {
  const minimo = min === undefined || min === '' ? -Infinity : Number(min);
  const maximo = max === undefined || max === '' ? Infinity : Number(max);
  const p = Number(step);
  const paso = step && step !== 'any' && p > 0 ? p : 1;
  const ajustar = (n: number) => Math.min(maximo, Math.max(minimo, n));
  const actual = Number(valor.replace(',', '.'));
  if (valor.trim() === '' || Number.isNaN(actual)) return String(ajustar(0));
  const cifras = Math.max(decimales(paso), decimales(actual));
  const nuevo = Number((actual + dir * paso).toFixed(cifras));
  return String(ajustar(nuevo));
}

/** Espera antes de empezar a repetir y ritmo de la repetición: empieza despacio y acelera hasta el mínimo. */
export const REPETIR = { espera: 400, inicial: 150, minimo: 25, factor: 0.88 };

function esNumero(el: EventTarget | null): el is HTMLInputElement {
  return el instanceof HTMLInputElement && el.type === 'number' && !el.disabled && !el.readOnly;
}

function zonaDelEvento(e: PointerEvent | MouseEvent, campo: HTMLInputElement): -1 | 0 | 1 {
  const r = campo.getBoundingClientRect();
  return zonaDe(e.clientX - r.left, r.width);
}

/** Da un paso en el campo y avisa como si se hubiera escrito (así se enteran los `bind:value`). */
export function dar(campo: HTMLInputElement, dir: 1 | -1): boolean {
  const nuevo = pasoSiguiente(campo.value, { min: campo.min, max: campo.max, step: campo.step }, dir);
  if (nuevo === campo.value) return false;
  campo.value = nuevo;
  campo.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}

/** Pone a vigilar los campos de número del documento. Devuelve la función que lo deshace. */
export function vigilarNumeros(doc: Document = document): () => void {
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  let pulsado: HTMLInputElement | null = null;

  function parar() {
    clearTimeout(temporizador);
    temporizador = undefined;
    if (pulsado) pulsado.dispatchEvent(new Event('change', { bubbles: true }));
    pulsado = null;
  }

  function abajo(e: PointerEvent) {
    if (e.button !== 0 || !esNumero(e.target)) return;
    const campo = e.target;
    const dir = zonaDelEvento(e, campo);
    if (!dir) return;
    // Sin foco ni teclado del móvil ni selección de texto al pulsar un botón.
    e.preventDefault();
    parar();
    pulsado = campo;
    dar(campo, dir);
    let ritmo = REPETIR.inicial;
    const repetir = () => {
      if (pulsado !== campo || !dar(campo, dir)) return;
      ritmo = Math.max(REPETIR.minimo, ritmo * REPETIR.factor);
      temporizador = setTimeout(repetir, ritmo);
    };
    temporizador = setTimeout(repetir, REPETIR.espera);
  }

  // La mano encima de un botón: puntero de pulsar; en la zona de escribir, el de texto.
  function mover(e: PointerEvent) {
    if (!esNumero(e.target)) return;
    const zona = zonaDelEvento(e, e.target);
    e.target.style.cursor = zona ? 'pointer' : '';
  }

  // La rueda del ratón no cambia el número sin querer al desplazar la página.
  function rueda(e: WheelEvent) {
    if (esNumero(e.target) && doc.activeElement === e.target) e.target.blur();
  }

  doc.addEventListener('pointerdown', abajo, true);
  doc.addEventListener('pointerup', parar, true);
  doc.addEventListener('pointercancel', parar, true);
  doc.addEventListener('pointermove', mover, true);
  doc.addEventListener('wheel', rueda, { capture: true, passive: true });
  const ventana = doc.defaultView;
  ventana?.addEventListener('blur', parar);
  return () => {
    parar();
    doc.removeEventListener('pointerdown', abajo, true);
    doc.removeEventListener('pointerup', parar, true);
    doc.removeEventListener('pointercancel', parar, true);
    doc.removeEventListener('pointermove', mover, true);
    doc.removeEventListener('wheel', rueda, true);
    ventana?.removeEventListener('blur', parar);
  };
}
