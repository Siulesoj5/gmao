/**
 * Que cada campo solo deje escribir lo que le toca, en todos los navegadores.
 *
 * Firefox deja escribir cualquier letra en un `<input type="number">` (Chrome la descarta), así que no se puede confiar
 * en el tipo del campo. Se vigilan todos los campos del documento, sin tocar cada formulario:
 *
 * - Al escribir se descarta el carácter que no vale, y el número que pasa del máximo o lleva más decimales de la cuenta.
 * - Al pegar se limpia lo pegado: «1.234,50 €» entra como 1234.50; si no queda nada que valga, no entra.
 * - Al salir del campo se avisa de lo que no se puede juzgar mientras se escribe: por debajo del mínimo, un email a medias…
 *
 * Los límites salen del propio campo: `min`, `max`, `step`, `type` e `inputmode`. Para los textos que no tienen un tipo
 * propio está `data-solo`: «nombre» (de una persona), «codigo» o «nif».
 *
 * El servidor lo comprueba todo otra vez: esto es para no equivocarse, no una medida de seguridad.
 */

export type Clase = 'numero' | 'fecha' | 'telefono' | 'email' | 'web' | 'nombre' | 'codigo' | 'nif';

export interface Regla {
  clase: Clase;
  /** Cifras decimales que admite un número. */
  decimales: number;
  negativo: boolean;
  max: number;
}

const SIN_PASO = 6;
/** Más allá no es una cantidad: es una tecla que se ha quedado pulsada. */
const CIFRAS_MAXIMAS = 12;

/** Decimales que admite un campo según su paso. Sin paso, el navegador cuenta de uno en uno. */
export function decimalesDe(step: string): number {
  if (step === 'any') return SIN_PASO;
  return /^\d*\.(\d+)$/.exec(step)?.[1]?.length ?? 0;
}

/** Lo que admite un campo. Null si admite cualquier texto. */
export function reglaDe(el: HTMLInputElement): Regla | null {
  const de = (clase: Clase): Regla => ({ clase, decimales: 0, negativo: false, max: Infinity });
  if (el.dataset.fecha !== undefined) return de('fecha');
  const solo = el.dataset.solo;
  if (solo === 'nombre' || solo === 'codigo' || solo === 'nif') return de(solo);
  if (el.type === 'tel') return de('telefono');
  if (el.type === 'email') return de('email');
  if (el.type === 'url') return de('web');
  const escrito = el.type === 'text' && (el.inputMode === 'numeric' || el.inputMode === 'decimal');
  if (el.type !== 'number' && !escrito) return null;
  return {
    clase: 'numero',
    decimales: escrito ? (el.inputMode === 'numeric' ? 0 : SIN_PASO) : decimalesDe(el.step),
    negativo: el.min === '' ? !escrito : Number(el.min) < 0,
    max: el.max === '' ? Infinity : Number(el.max),
  };
}

const VALE: Record<Exclude<Clase, 'numero'>, RegExp> = {
  fecha: /[\d/.-]/,
  // Con la extensión: «961 234 567 ext. 12».
  telefono: /[\d\s+().\-/extEXT]/,
  email: /[^\s,;:()<>[\]\\"]/,
  web: /[^\s<>"]/,
  nombre: /[\p{L}\p{M}\s.,'’·ªº-]/u,
  codigo: /[A-Za-z0-9._-]/,
  nif: /[A-Za-z0-9\s.-]/,
};

const QUE_ES: Record<Exclude<Clase, 'numero'>, string> = {
  fecha: 'Escribe la fecha como 15/12/2026',
  telefono: 'Solo el número de teléfono',
  email: 'Un email no lleva espacios ni ese signo',
  web: 'Una dirección web no lleva espacios',
  nombre: 'Un nombre no lleva números ni signos',
  codigo: 'Solo letras sin tilde, números, puntos y guiones',
  nif: 'Solo letras y números',
};

const vale = (r: Regla, c: string): boolean => {
  if (r.clase !== 'numero') return VALE[r.clase].test(c);
  return /\d/.test(c) || (r.decimales > 0 && /[.,]/.test(c)) || (r.negativo && c === '-');
};

/** Por qué no vale lo que se acaba de teclear, o vacío si vale. `antes` es lo que había, si se sabe. */
export function motivo(r: Regla, tecleado: string, antes = ''): string {
  const mal = [...tecleado].find((c) => !vale(r, c));
  if (r.clase !== 'numero') return mal === undefined ? '' : QUE_ES[r.clase];
  if (mal === undefined) {
    if (/[.,]/.test(tecleado) && /[.,]/.test(antes)) return 'Ya tiene decimales';
    return tecleado.includes('-') && antes.includes('-') ? 'Ya es negativo' : '';
  }
  if (/[.,]/.test(mal)) return 'Sin decimales';
  return mal === '-' ? 'No puede ser negativo' : 'Solo números';
}

/** Lo que queda de un texto pegado, o vacío si no hay nada que valga. Los números, con punto decimal. */
export function limpiarPegado(r: Regla, pegado: string): string {
  // «Tel. 961 234 567»: el número empieza en la primera cifra.
  const t = r.clase === 'telefono' ? pegado.trim().replace(/^[^\d+]+/, '') : pegado.trim();
  if (r.clase !== 'numero') return [...t].filter((c) => vale(r, c)).join('');
  // Un número con lo que suele llevar alrededor (€, %, h, min…), no el primero que salga en una frase.
  const m = /^([-−]?)\s*(\d[\d\s.,]*)\s*[^\d\s]{0,4}$/u.exec(t);
  if (!m) return '';
  let n = m[2]!.replace(/\s/g, '').replace(/[.,]$/, '');
  const comas = n.split(',').length - 1;
  const puntos = n.split('.').length - 1;
  if (comas && puntos) {
    // El último separador es el de los decimales.
    n = n.lastIndexOf(',') > n.lastIndexOf('.') ? n.replaceAll('.', '').replace(',', '.') : n.replaceAll(',', '');
  } else if (comas > 1 || puntos > 1 || (r.decimales === 0 && /^\d{1,3}[.,]\d{3}$/.test(n))) {
    n = n.replace(/[.,]/g, '');
  } else n = n.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(n)) return '';
  const signo = m[1] ? '-' : '';
  if (signo && !r.negativo) return '';
  const [, dec = ''] = n.split('.');
  return dec.length > r.decimales ? '' : signo + n;
}

const es = (n: number): string => n.toLocaleString('es-ES', { maximumFractionDigits: SIN_PASO });

/** Por qué se pasa de la cuenta un número ya escrito, o vacío. */
export function seExcede(r: Regla, valor: string): string {
  if (r.clase !== 'numero' || !valor) return '';
  const n = Number(valor.replace(',', '.'));
  if (Number.isNaN(n)) return '';
  if (n > r.max) return `Como mucho, ${es(r.max)}`;
  const [entera = '', dec = ''] = valor.replace('-', '').split(/[.,]/);
  if (entera.length > CIFRAS_MAXIMAS) return 'Es un número demasiado largo';
  if (dec.length > r.decimales) return r.decimales ? `Como mucho, ${r.decimales} decimales` : 'Sin decimales';
  return '';
}

/** Lo que falla en un campo al salir de él, dicho para una persona. Vacío si está bien o sin rellenar. */
export function falloAlSalir(el: HTMLInputElement, r: Regla): string {
  const v = el.validity;
  if (r.clase === 'telefono' && el.value) {
    const cifras = el.value.split(/ext|x/i)[0]!.replace(/\D/g, '').length;
    return cifras < 6 || cifras > 15 ? 'No parece un teléfono: tiene entre 6 y 15 cifras' : '';
  }
  if (v.badInput) return r.clase === 'numero' ? 'No es un número' : 'No es válido';
  if (v.typeMismatch) return r.clase === 'email' ? 'El email está incompleto' : 'La dirección web no es válida';
  if (r.clase !== 'numero' || !el.value) return '';
  if (v.rangeUnderflow) return `Tiene que ser ${es(Number(el.min))} o más`;
  if (v.rangeOverflow) return `Como mucho, ${es(r.max)}`;
  const paso = Number(el.step);
  return v.stepMismatch && paso > 0 && paso < 1 ? `Va de ${es(paso)} en ${es(paso)}` : '';
}

/** «www.ejemplo.es» es una dirección para quien la escribe: se le pone el https:// que falta. */
export const conProtocolo = (v: string): string =>
  /^[\w-]+(\.[\w-]+)+([/?#:].*)?$/.test(v.trim()) ? `https://${v.trim()}` : v;

const campoDe = (e: Event): HTMLInputElement | null =>
  e.target instanceof HTMLInputElement && !e.target.readOnly && !e.target.disabled ? e.target : null;

const avisarDelCambio = (el: HTMLInputElement) => el.dispatchEvent(new Event('input', { bubbles: true }));

/** Pone a vigilar los campos del documento. Devuelve la función que lo deshace. */
export function vigilarValores(doc: Document = document): () => void {
  /** El último valor bueno de cada campo, para volver a él. */
  const previo = new WeakMap<HTMLInputElement, string>();
  /** Campos en los que se acaba de escribir la coma: con «12,» algunos navegadores dan 12 y otros, nada. */
  const conComa = new WeakSet<HTMLInputElement>();
  const nota = doc.createElement('div');
  nota.className = 'nota-campo';
  nota.setAttribute('role', 'status');
  nota.hidden = true;
  doc.body.appendChild(nota);
  let reloj: ReturnType<typeof setTimeout> | undefined;

  function callar() {
    clearTimeout(reloj);
    nota.hidden = true;
  }
  function decir(el: HTMLInputElement, texto: string) {
    clearTimeout(reloj);
    // Dentro de una ventana modal, fuera de ella no se vería.
    const sitio = el.closest('dialog') ?? doc.body;
    if (nota.parentElement !== sitio) sitio.appendChild(nota);
    nota.textContent = texto;
    nota.hidden = false;
    const caja = el.getBoundingClientRect();
    const alto = nota.offsetHeight;
    const debajo = caja.bottom + 4 + alto <= innerHeight;
    nota.style.top = `${debajo ? caja.bottom + 4 : caja.top - 4 - alto}px`;
    nota.style.left = `${Math.max(8, Math.min(caja.left, innerWidth - nota.offsetWidth - 8))}px`;
    reloj = setTimeout(callar, 3500);
  }

  /** Si no admite lo tecleado, lo dice y devuelve true. */
  function rechaza(el: HTMLInputElement, r: Regla, tecleado: string): boolean {
    // Con un número a medias («12,»), el navegador no enseña lo escrito: solo que todavía no es un número.
    const habia = el.value + (conComa.has(el) ? ',' : '') + (el.validity.badInput ? '-,' : '');
    const por = motivo(r, tecleado, habia);
    if (por) decir(el, por);
    else if (r.clase === 'numero' && /[.,]/.test(tecleado)) conComa.add(el);
    return por !== '';
  }

  // Con el teclado se para antes de que llegue al campo: al parar `beforeinput`, Firefox se come la coma de «12,».
  function tecla(e: KeyboardEvent) {
    const el = campoDe(e);
    const r = el && reglaDe(el);
    if (!el || !r || e.key.length !== 1 || e.ctrlKey || e.metaKey || e.isComposing) return;
    if (rechaza(el, r, e.key)) e.preventDefault();
    else if (e.key === ',' && el.type === 'number') {
      // Un navegador que no esté en español descarta la coma, y «12,5» se quedaría en 125. El punto vale en todos.
      e.preventDefault();
      doc.execCommand('insertText', false, '.');
    }
  }

  // Lo que no pasa por el teclado físico: el del móvil, el dictado o arrastrar un texto.
  function antes(e: InputEvent) {
    const el = campoDe(e);
    const r = el && reglaDe(el);
    // Lo que se compone con el teclado del móvil no se puede parar aquí: se repasa en `escrito`.
    if (!el || !r || !e.data || e.isComposing) return;
    const mal = [...e.data].some((c) => !vale(r, c));
    if (mal && rechaza(el, r, e.data)) e.preventDefault();
  }

  function pegar(e: ClipboardEvent) {
    const el = campoDe(e);
    const r = el && reglaDe(el);
    const t = e.clipboardData?.getData('text') ?? '';
    if (!el || !r || !t) return;
    const limpio = limpiarPegado(r, t);
    if (limpio === t) return;
    e.preventDefault();
    if (limpio) doc.execCommand('insertText', false, limpio);
    else decir(el, r.clase === 'numero' ? 'Lo copiado no vale como número en este campo' : QUE_ES[r.clase]);
  }

  function entrar(e: Event) {
    const el = campoDe(e);
    if (!el) return;
    previo.set(el, el.value);
    conComa.delete(el);
    const r = el.dataset.mal === undefined ? null : reglaDe(el);
    const por = r && falloAlSalir(el, r);
    if (por) decir(el, por);
  }

  function escrito(e: Event) {
    const el = campoDe(e);
    const r = el && reglaDe(el);
    if (!el || !r) return;
    delete el.dataset.mal;
    // Con otra cifra detrás, la coma ya se ve en el valor; y al borrar puede haberse ido.
    if (!(e instanceof InputEvent) || !/^[.,]$/.test(e.data ?? '')) conComa.delete(el);
    if (r.clase !== 'numero') {
      if (e instanceof InputEvent && e.isComposing) return;
      const limpio = [...el.value].filter((c) => vale(r, c)).join('');
      if (limpio !== el.value) {
        el.value = limpio;
        decir(el, QUE_ES[r.clase]);
      }
      return;
    }
    const antiguo = previo.get(el) ?? '';
    const por = seExcede(r, el.value);
    // Si ya se pasaba al entrar, se deja ir recortando.
    if (por && !(antiguo && seExcede(r, antiguo) && el.value.length <= antiguo.length)) {
      el.value = antiguo;
      decir(el, por);
    } else if (el.value || !el.validity.badInput) previo.set(el, el.value);
  }

  function salir(e: Event) {
    const el = campoDe(e);
    const r = el && reglaDe(el);
    if (!el || !r) return;
    if (r.clase === 'web' && el.value && conProtocolo(el.value) !== el.value) {
      el.value = conProtocolo(el.value);
      avisarDelCambio(el);
    }
    const por = falloAlSalir(el, r);
    if (por) {
      el.dataset.mal = '';
      decir(el, por);
    } else {
      delete el.dataset.mal;
      callar();
    }
  }

  // En la fase de captura: se corrige antes de que Svelte lea el valor.
  const oyentes: [string, (e: never) => void][] = [
    ['keydown', tecla],
    ['beforeinput', antes],
    ['paste', pegar],
    ['focusin', entrar],
    ['input', escrito],
    ['focusout', salir],
    ['scroll', callar],
  ];
  for (const [tipo, f] of oyentes) doc.addEventListener(tipo, f as EventListener, true);
  return () => {
    for (const [tipo, f] of oyentes) doc.removeEventListener(tipo, f as EventListener, true);
    clearTimeout(reloj);
    nota.remove();
  };
}

/** Lo que se cuenta por piezas: no hay medio retén ni media caja. */
const POR_PIEZAS = new Set(['ud', 'uds', 'juego', 'caja', 'rollo']);

/** Mínimo y paso de una cantidad según su unidad: enteros lo que va por piezas, con decimales los litros o metros. */
export function cantidadDe(unidad: string | undefined, conCero = false): { min: number; step: number | 'any' } {
  const entera = POR_PIEZAS.has((unidad ?? '').trim().toLowerCase());
  return { min: conCero ? 0 : entera ? 1 : 0.001, step: entera ? 1 : 'any' };
}
