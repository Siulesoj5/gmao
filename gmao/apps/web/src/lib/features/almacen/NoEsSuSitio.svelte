<script lang="ts">
  import { api } from '#lib/api/client.ts';

  /** Antes de que algo entre en un almacén: si no es su sitio, se dice y se pregunta por qué se deja ahí. */
  let {
    almacen_id,
    entran,
    motivo = $bindable(),
  }: {
    almacen_id: number;
    entran: readonly { repuesto_id: number; cantidad: number | null }[];
    motivo: string;
  } = $props();
  const lineas = $derived(
    entran
      .filter((x) => (x.cantidad ?? 0) > 0)
      .map((x) => `${x.repuesto_id}x${x.cantidad}`)
      .join(','),
  );
  const pegas = $derived(
    almacen_id && lineas
      ? api('GET', '/api/almacen/sitio', { query: { almacen_id, lineas } }).catch(() => [])
      : Promise.resolve([]),
  );
</script>

{#await pegas then l}
  {#if l.length}
    <div class="aviso" role="status">
      <strong>{l.some((p) => p.impide) ? 'Ahí no se puede guardar' : 'No es su sitio'}</strong>
      <ul>
        {#each l as p (p.repuesto_id)}<li>{p.repuesto}: {p.pega}.</li>{/each}
      </ul>
      {#if l.some((p) => p.impide)}Elige otro almacén.
      {:else}
        <label>Por qué se guarda ahí <input required maxlength="200" bind:value={motivo} /></label>
      {/if}
    </div>
  {/if}
{/await}

<style>
  ul {
    margin: 6px 0;
    padding-left: 20px;
  }
  label {
    display: grid;
    gap: 4px;
  }
</style>
