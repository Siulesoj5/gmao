<script lang="ts">
  import Icono from '../marco/Icono.svelte';
  import { teclasAtajo } from './atajo.ts';

  /** Lo que abre la búsqueda: con aspecto de campo en la cabecera, o solo la lupa donde no hay sitio. */
  let {
    abrir,
    soloIcono = false,
    t = (x: string) => x,
  }: { abrir: () => void; soloIcono?: boolean; t?: (texto: string) => string } = $props();
</script>

{#if soloIcono}
  <button class="btn sutil" type="button" aria-label={t('Buscar')} aria-haspopup="dialog" onclick={abrir}>
    <Icono nombre="search" />
  </button>
{:else}
  <button
    class="campo-busqueda"
    type="button"
    aria-label={t('Buscar')}
    aria-haspopup="dialog"
    aria-keyshortcuts="Control+K Meta+K"
    onclick={abrir}
  >
    <Icono nombre="search" tamano={16} />
    <span class="texto">{t('Buscar…')}</span>
    <span class="teclas" aria-hidden="true">
      {#each teclasAtajo() as k (k)}<kbd>{k}</kbd>{/each}
    </span>
  </button>
{/if}

<style>
  .campo-busqueda {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    width: 260px;
    padding: 6px 7px 6px 10px;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--hoja);
    color: var(--muted);
    font: inherit;
    font-size: 14px;
    cursor: pointer;
  }
  .campo-busqueda:hover {
    border-color: var(--linea);
    color: var(--text);
  }
  .campo-busqueda:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
  .texto {
    flex: 1;
    text-align: left;
  }
  .teclas {
    display: inline-flex;
    gap: 3px;
  }
  kbd {
    font: inherit;
    font-size: 11.5px;
    line-height: 1.5;
    padding: 0 5px;
    border: 1px solid var(--border);
    border-radius: 4px;
    background: var(--panel-2);
    color: var(--muted);
  }
  @media (max-width: 1100px) {
    .campo-busqueda {
      width: 170px;
    }
  }
</style>
