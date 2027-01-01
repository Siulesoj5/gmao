<script lang="ts">
  import Icono from '#lib/features/marco/Icono.svelte';
  import { api } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import type { Revision } from './etiquetas.ts';

  /** Lo que lleva una revisión: sus archivos, el texto y el enlace al original. */
  let {
    r,
    documento = 0,
    alCambiar,
  }: {
    r: Revision;
    /** Con él, se puede decir si el enlace funciona. */
    documento?: number;
    alCambiar?: () => void;
  } = $props();
  const form = new EstadoForm();
  const decir = (funciona: boolean) =>
    form.run(async () => {
      await api('POST', '/api/documentos/{id}/enlace', {
        params: { id: documento },
        body: { revision_id: r.id, funciona },
      });
      avisos.ok('Apuntado');
      alCambiar?.();
    });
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
    {#if r.enlace_funciona === false}<span class="chapa alerta">No funcionaba el {fecha(r.enlace_mirado)}</span>
    {:else if r.enlace_mirado}<span class="muted">Funcionaba el {fecha(r.enlace_mirado)}</span>{/if}
  </p>
  {#if documento}
    <p class="fila">
      <span class="muted">¿Lo has abierto?</span>
      <button class="btn" type="button" disabled={form.ocupado} onclick={() => void decir(true)}>Funciona</button>
      <button class="btn" type="button" disabled={form.ocupado} onclick={() => void decir(false)}>No funciona</button>
    </p>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  {/if}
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
