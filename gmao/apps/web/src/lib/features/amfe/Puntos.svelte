<script lang="ts">
  import { EJES, type Eje, type Escala, pasa } from './vista.ts';

  /** Las tres preguntas con las que se puntúa un fallo, y lo que da. */
  let { escala, puntos = $bindable() }: { escala: Escala; puntos: Record<Eje, number> } = $props();
  const listo = $derived(puntos.gravedad > 0 && puntos.frecuencia > 0 && puntos.deteccion > 0);
</script>

{#each Object.entries(EJES) as [k, nombre] (k)}
  <label>
    {nombre}
    <select required bind:value={puntos[k as Eje]}>
      <option value={0} disabled>Elige…</option>
      {#each escala[k as Eje] as n (n.valor)}<option value={n.valor}>{n.valor}. {n.texto}</option>{/each}
    </select>
  </label>
{/each}
{#if listo}
  <p>
    Da <b>{puntos.gravedad * puntos.frecuencia * puntos.deteccion}</b>.
    {pasa(puntos, escala) ? 'Pasa del límite: habrá que decidir qué se hace.' : 'Está por debajo del límite.'}
  </p>
{/if}

<style>
  label {
    display: grid;
    gap: 4px;
  }
  p {
    margin: 0;
  }
</style>
