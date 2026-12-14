<script lang="ts" generics="T">
  import type { Snippet } from 'svelte';
  import { mensajeDeError } from '#lib/api/client.ts';

  /** Enseña «Cargando…», el error o el contenido de una promesa. */
  let { promesa, children }: { promesa: Promise<T>; children: Snippet<[T]> } = $props();
</script>

{#await promesa}
  <p class="muted" role="status">Cargando…</p>
{:then datos}
  {@render children(datos)}
{:catch e}
  <p class="error" role="alert">{mensajeDeError(e)}</p>
{/await}
