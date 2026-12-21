<script lang="ts">
  import { CODIGO_VALIDO, siguienteCodigo } from './codigos.ts';

  /**
   * Un código que no se puede repetir. Mientras se escribe enseña los que ya empiezan así, avisa si está cogido (y de
   * quién es) y propone el siguiente de la serie.
   */
  let {
    valor = $bindable(''),
    existentes,
    propio = '',
    etiqueta = 'Código',
    max = 20,
    minusculas = false,
    alEscribir,
  }: {
    valor?: string;
    existentes: readonly { codigo: string; nombre: string }[];
    /** El que ya tiene lo que se está cambiando: ese sí puede ser. */
    propio?: string;
    etiqueta?: string;
    max?: number;
    minusculas?: boolean;
    alEscribir?: () => void;
  } = $props();
  const id = $props.id();
  const v = $derived(valor.trim().toUpperCase());
  const otros = $derived(existentes.filter((e) => e.codigo.toUpperCase() !== propio.toUpperCase()));
  const cogido = $derived(v ? otros.find((e) => e.codigo.toUpperCase() === v) : undefined);
  const mal = $derived(v !== '' && !CODIGO_VALIDO.test(v));
  const error = $derived(
    cogido
      ? `Ya lo tiene «${cogido.nombre}»`
      : mal
        ? 'Solo letras sin tilde, números, puntos y guiones, sin espacios'
        : '',
  );
  const libre = $derived(
    siguienteCodigo(
      existentes.map((e) => e.codigo),
      v,
    ),
  );
  // Se propone al crear, o al cambiarlo por uno cogido. Si lo escrito ya vale y termina en número, no hace falta.
  const propuesta = $derived(
    libre && libre !== v && libre.length <= max && (cogido || (!propio && !/\d$/.test(v))) ? libre : null,
  );
  const iguales = $derived(
    v && !cogido && v !== propio.toUpperCase() ? otros.filter((e) => e.codigo.toUpperCase().startsWith(v)) : [],
  );
  let campo = $state<HTMLInputElement>();
  $effect(() => campo?.setCustomValidity(error));
</script>

<div class="campo con-codigo">
  <label for={id}>{etiqueta}</label>
  <input
    {id}
    required
    maxlength={max}
    autocomplete="off"
    spellcheck="false"
    aria-describedby="{id}-nota"
    aria-invalid={error !== ''}
    bind:this={campo}
    bind:value={
      () => valor,
      (x: string) => {
        valor = minusculas ? x.toLowerCase() : x.toUpperCase();
        alEscribir?.();
      }
    }
  />
  <small id="{id}-nota" aria-live="polite">
    {#if error}<span class="error">{error}.</span>{/if}
    {#if iguales.length}
      <span class="muted">
        Ya hay {iguales
          .slice(0, 3)
          .map((e) => e.codigo)
          .join(', ')}{iguales.length > 3 ? ` y ${iguales.length - 3} más` : ''}.
      </span>
    {/if}
    {#if propuesta}
      <button
        type="button"
        onclick={() => {
          valor = propuesta;
          alEscribir?.();
        }}
      >
        Usar {propuesta}, que está libre
      </button>
    {/if}
  </small>
</div>

<style>
  .campo {
    align-content: start;
  }
  /* Con el aviso a la vista, los campos de al lado no bajan con él. */
  :global(.rejilla:has(> .con-codigo > small > *) > .campo) {
    align-content: start;
  }
  label {
    font-size: 13px;
    color: var(--muted);
  }
  button {
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--link);
    font: inherit;
    cursor: pointer;
  }
  button:hover {
    text-decoration: underline;
  }
</style>
