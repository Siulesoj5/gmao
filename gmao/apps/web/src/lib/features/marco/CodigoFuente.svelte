<script lang="ts">
  import { api } from '#lib/api/client.ts';

  /**
   * «Código fuente» (licencia AGPL): quien usa el programa por la red tiene derecho a su código.
   * Sale si el administrador ha puesto el enlace en Configuración. Ver docs/ingenieria/adr/0006-licencia-agpl.md.
   */
  let { cargar = () => api('GET', '/api/acerca') }: { cargar?: () => Promise<{ codigo_fuente: string | null }> } =
    $props();
  let url = $state<string | null>(null);

  $effect(() => {
    cargar()
      .then((r) => (url = r.codigo_fuente))
      .catch(() => (url = null));
  });
</script>

{#if url}
  <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- es una dirección de fuera del programa -->
  <a class="fuente" href={url} target="_blank" rel="noopener noreferrer">Código fuente</a>
{/if}

<style>
  .fuente {
    color: var(--muted);
    font-size: 13px;
  }
</style>
