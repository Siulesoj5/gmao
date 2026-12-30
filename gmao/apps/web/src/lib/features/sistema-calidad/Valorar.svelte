<script lang="ts">
  import { IMPACTO, PROBABILIDAD, type Riesgo } from './vista.ts';

  /** Probabilidad e impacto, de 1 a 5, con lo que quiere decir cada número. */
  let {
    tipo,
    probabilidad = $bindable(),
    impacto = $bindable(),
  }: { tipo: Riesgo['tipo']; probabilidad: number; impacto: number } = $props();
</script>

<label>
  Cómo de probable es
  <select bind:value={probabilidad}>
    {#each PROBABILIDAD as n, i (n)}<option value={i + 1}>{i + 1}. {n}</option>{/each}
  </select>
</label>
<label>
  {tipo === 'riesgo' ? 'Cuánto daño haría' : 'Cuánto se ganaría'}
  <select bind:value={impacto}>
    {#each IMPACTO as n, i (n)}<option value={i + 1}>{i + 1}. {n}</option>{/each}
  </select>
</label>

<style>
  label {
    display: grid;
    gap: 4px;
  }
</style>
