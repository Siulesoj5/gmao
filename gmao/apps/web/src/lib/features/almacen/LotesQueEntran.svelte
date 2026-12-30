<script lang="ts">
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { type Control, type LoteQueEntra, loteVacio, partirSeries } from './lotes.ts';

  /** Qué lotes o números de serie entran. */
  let {
    control,
    cantidad,
    nombre,
    lotes = $bindable(),
  }: { control: Control; cantidad: number | null; nombre: string; lotes: LoteQueEntra[] } = $props();
  let series = $state('');
  const leidas = $derived(partirSeries(series).length);
</script>

{#if control === 'serie'}
  <label>
    Números de serie de {nombre}, uno por línea ({leidas} de {cantidad ?? 0})
    <textarea
      rows={Math.min(8, Math.max(2, cantidad ?? 2))}
      required
      bind:value={series}
      oninput={() => (lotes = partirSeries(series))}></textarea>
  </label>
{:else if control === 'lote'}
  <fieldset>
    <legend>Lotes de {nombre}</legend>
    {#each lotes as l, i (i)}
      <div class="fila">
        <label>Lote <input required maxlength="80" bind:value={l.codigo} /></label>
        {#if lotes.length > 1}
          <label>Cantidad <input type="number" required min="0.001" step="any" bind:value={l.cantidad} /></label>
        {/if}
        <label>Caduca <CampoFecha bind:value={l.caduca} /></label>
        <label>Certificado <input maxlength="120" placeholder="Número" bind:value={l.certificado} /></label>
        {#if lotes.length > 1}
          <button type="button" class="btn sutil" onclick={() => (lotes = lotes.filter((_, j) => j !== i))}>
            Quitar
          </button>
        {/if}
      </div>
    {/each}
    <button type="button" class="btn sutil" onclick={() => (lotes = [...lotes, loteVacio()])}>Hay otro lote</button>
  </fieldset>
{/if}

<style>
  fieldset {
    border: 0;
    padding: 0;
    margin: 0;
    min-width: 0;
  }
  label {
    display: grid;
    gap: 4px;
  }
  .fila {
    align-items: end;
    margin: 6px 0;
  }
  input[type='number'] {
    width: 110px;
  }
</style>
