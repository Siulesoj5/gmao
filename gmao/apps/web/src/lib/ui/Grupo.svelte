<script lang="ts">
  import type { Snippet } from 'svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { menuContextual } from './clic-derecho.ts';
  import { menuGrupo } from './grupos.ts';

  /**
   * Un grupo de una lista: una cabecera que se pliega al pulsarla (con su nombre, cuántos hay y, si se quiere, algo a
   * la derecha) y el contenido debajo.
   */
  let {
    nombre,
    n,
    plegado = false,
    alternar,
    cabeza,
    derecha,
    children,
  }: {
    nombre: string;
    n?: number;
    plegado?: boolean;
    alternar?: () => void;
    /** Lo que se pinta en vez del nombre (una pastilla de estado, un icono…). */
    cabeza?: Snippet;
    derecha?: Snippet;
    children: Snippet;
  } = $props();
  let barra = $state<HTMLElement>();
</script>

<section class="grupo" aria-label={nombre}>
  <div class="barra" use:menuContextual={() => (alternar ? menuGrupo(barra, plegado, alternar) : [])} bind:this={barra}>
    <button
      type="button"
      class="cabeza si-imprimir"
      aria-expanded={!plegado}
      onclick={() => alternar?.()}
      disabled={!alternar}
    >
      <span class="flecha" class:plegado><Icono nombre="chevron-down" tamano={16} /></span>
      {#if cabeza}{@render cabeza()}{:else}<span class="nombre">{nombre}</span>{/if}
      {#if n !== undefined}<span class="n">{n}</span>{/if}
    </button>
    {#if derecha}<span class="derecha">{@render derecha()}</span>{/if}
  </div>
  {#if !plegado}{@render children()}{/if}
</section>

<style>
  .grupo {
    margin: 0 0 18px;
  }
  .barra {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0 0 8px;
  }
  .cabeza {
    font: inherit;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    border: 0;
    background: transparent;
    color: var(--text);
    padding: 2px 4px 2px 0;
    text-align: left;
    cursor: pointer;
  }
  .cabeza:disabled {
    cursor: default;
  }
  .flecha {
    display: inline-flex;
    color: var(--muted);
    transition: transform 0.12s;
  }
  .flecha.plegado {
    transform: rotate(-90deg);
  }
  .nombre {
    font-weight: 600;
    font-size: 14.5px;
  }
  .n {
    color: var(--muted);
    font-size: 13.5px;
  }
  @media (max-width: 720px) {
    .barra {
      flex-wrap: wrap;
    }
    .derecha {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      max-width: 100%;
    }
  }
  @media print {
    .barra {
      break-after: avoid;
    }
    .flecha,
    .derecha {
      display: none;
    }
  }
  .derecha {
    margin-left: auto;
    color: var(--muted);
    font-size: 13px;
  }
</style>
