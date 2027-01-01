<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { dondeEsta, tarda } from './salidas.ts';

  /** En una orden, si la máquina no está en su sitio: así nadie va a buscarla donde no está. */
  let { activo }: { activo: number } = $props();
  const fuera = $derived(
    api('GET', '/api/activos/{id}/salidas', { params: { id: activo } })
      .then((l) => l.find((x) => !x.vuelta))
      .catch(() => undefined),
  );
</script>

{#await fuera then x}
  {#if x}
    <p>
      <span class="chapa {tarda(x) ? 'alerta' : 'aviso'}">La máquina no está en su sitio</span>
      {dondeEsta(x)}
    </p>
  {/if}
{/await}
