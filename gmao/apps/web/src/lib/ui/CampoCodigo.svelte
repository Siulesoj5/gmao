<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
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
    clase,
    alEscribir,
  }: {
    valor?: string;
    existentes: readonly { codigo: string; nombre: string }[];
    /** El que ya tiene lo que se está cambiando: ese sí puede ser. */
    propio?: string;
    etiqueta?: string;
    max?: number;
    minusculas?: boolean;
    /** Lo que puede numerar el programa: si la organización lo quiere así, se puede dejar vacío. */
    clase?: 'activo' | 'repuesto' | 'proveedor';
    alEscribir?: () => void;
  } = $props();
  let automatico = $state<string | null>(null);
  $effect(() => {
    const que = clase;
    if (!que || propio) return;
    void api('GET', '/api/codigos-automaticos').then(
      (l) => (automatico = l.find((x) => x.clase === que)?.siguiente ?? null),
      () => undefined,
    );
  });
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
    libre && !(automatico && !v) && libre !== v && libre.length <= max && (cogido || (!propio && !/\d$/.test(v)))
      ? libre
      : null,
  );
  const iguales = $derived(
    v && !cogido && v !== propio.toUpperCase() ? otros.filter((e) => e.codigo.toUpperCase().startsWith(v)) : [],
  );
  let campo = $state<HTMLInputElement>();
  $effect(() => campo?.setCustomValidity(error));
</script>

<div class="campo con-codigo">
  <label for={id}><Icono nombre="hash" tamano={16} />{etiqueta}</label>
  <input
    {id}
    data-solo="codigo"
    required={!automatico}
    placeholder={automatico ? `Se pondrá ${automatico}` : 'Obligatorio'}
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
