<script lang="ts">
  import { type Peligro, PELIGROS } from './sitio.ts';

  /** Temperaturas y peligros: los de una cosa, o los que aguanta un almacén. */
  let {
    temp_min = $bindable(),
    temp_max = $bindable(),
    peligros = $bindable(),
    titulo,
  }: { temp_min: number | null; temp_max: number | null; peligros: Peligro[]; titulo: string } = $props();
  const lista = Object.entries(PELIGROS) as [Peligro, string][];
</script>

<fieldset>
  <legend>Temperatura</legend>
  <div class="fila">
    <label>De <input type="number" min="-100" max="200" step="0.1" bind:value={temp_min} /></label>
    <label>a <input type="number" min="-100" max="200" step="0.1" bind:value={temp_max} /> °C</label>
  </div>
</fieldset>
<fieldset>
  <legend>{titulo}</legend>
  <div class="peligros">
    {#each lista as [v, n] (v)}
      <label><input type="checkbox" value={v} bind:group={peligros} />{n}</label>
    {/each}
  </div>
</fieldset>

<style>
  fieldset {
    margin: 0 0 12px;
    padding: 0;
    border: 0;
  }
  legend {
    padding: 0 0 6px;
  }
  label {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  input[type='number'] {
    width: 80px;
  }
  .peligros {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
    gap: 8px 12px;
  }
  input[type='checkbox'] {
    flex: none;
    width: 16px;
  }
</style>
