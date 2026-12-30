<script lang="ts">
  import Icono from '#lib/features/marco/Icono.svelte';
  import { fecha } from '#lib/ui/formato.ts';
  import type { Revision } from './etiquetas.ts';

  /** Lo que lleva una revisión: sus archivos, el texto y el enlace al original. */
  let { r }: { r: Revision } = $props();
</script>

{#if r.archivos.length}
  <ul>
    {#each r.archivos as a (a.id)}
      <li>
        <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- es un archivo de la API, no una pantalla -->
        <a class="btn" href="/api/adjuntos/{a.id}" target="_blank" rel="noopener">
          <Icono nombre="file-text" tamano={15} />{a.nombre}
        </a>
      </li>
    {/each}
  </ul>
{/if}
{#if r.contenido}<p class="texto">{r.contenido}</p>{/if}
{#if r.enlace}
  <p>
    <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- es una página de fuera -->
    <a href={r.enlace} target="_blank" rel="noopener noreferrer">Ver el original en internet</a>
  </p>
{/if}
{#if r.emision}<p class="muted">Fecha del documento: {fecha(r.emision)}</p>{/if}

<style>
  ul {
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin: 0 0 12px;
    padding: 0;
  }
  li {
    min-width: 0;
  }
  li a {
    max-width: 100%;
    white-space: normal;
    overflow-wrap: anywhere;
  }
  .texto {
    white-space: pre-line;
    max-width: 70ch;
  }
</style>
