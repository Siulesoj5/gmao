<script lang="ts">
  import { fechaATexto, textoAFecha } from './selector-fecha.ts';

  /**
   * Un campo de fecha con el aspecto de la aplicación: enseña la fecha como 15/12/2026 (o «dd/mm/aaaa» en gris si está
   * vacío) en lugar del texto del navegador. Al pulsarlo se abre el calendario propio (SelectorFecha.svelte, que lo
   * reconoce por `data-fecha`), y también se puede escribir la fecha a mano. El valor sigue siendo AAAA-MM-DD.
   */
  let {
    value = $bindable(''),
    min,
    max,
    required = false,
    disabled = false,
    'aria-label': etiqueta,
    cambiar,
  }: {
    value?: string | null;
    min?: string | null;
    max?: string | null;
    required?: boolean;
    disabled?: boolean;
    'aria-label'?: string;
    /** Se llama al cambiar (para quien no usa bind:value). */
    cambiar?: (v: string) => void;
  } = $props();

  let campo = $state<HTMLInputElement>();
  // El calendario propio avisa con el evento «fecha» y el día elegido (vacío si se borra).
  $effect(() => {
    const el = campo;
    if (!el) return;
    const alElegir = (e: Event) => {
      escribiendo = false;
      poner((e as CustomEvent<string>).detail);
    };
    el.addEventListener('fecha', alElegir);
    return () => el.removeEventListener('fecha', alElegir);
  });
  let texto = $state('');
  let escribiendo = $state(false);
  // Mientras no se escribe, el texto sigue al valor.
  $effect(() => {
    const v = fechaATexto(value);
    if (!escribiendo) texto = v;
  });

  function poner(v: string) {
    if (v === (value ?? '')) return;
    value = v;
    cambiar?.(v);
  }
  /** Lo escrito a mano: si es una fecha que vale (y dentro de los límites), se queda; si no, vuelve la de antes. */
  function confirmar() {
    escribiendo = false;
    const v = textoAFecha(texto);
    if (v === null || (v && ((min && v < min) || (max && v > max)))) texto = fechaATexto(value);
    else poner(v);
  }
</script>

<input
  class="campo-fecha"
  type="text"
  inputmode="numeric"
  autocomplete="off"
  placeholder="dd/mm/aaaa"
  aria-label={etiqueta}
  data-fecha={value ?? ''}
  data-min={min ?? ''}
  data-max={max ?? ''}
  {required}
  {disabled}
  bind:value={texto}
  oninput={() => (escribiendo = true)}
  onblur={confirmar}
  onkeydown={(e) => {
    if (e.key === 'Enter' && escribiendo) confirmar();
  }}
  bind:this={campo}
/>
