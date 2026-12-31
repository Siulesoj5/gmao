<script lang="ts">
  /** Las horas en las que está abierto un día. Sin ninguna, cerrado. */
  let {
    tramos = $bindable(),
    nombre,
    vacio = 'Cerrado',
  }: { tramos: { de: string; a: string }[]; nombre: string; vacio?: string } = $props();
</script>

<div class="tramos">
  {#each tramos as t, i (i)}
    <span>
      <input type="time" required aria-label="{nombre}, desde" bind:value={t.de} />
      a
      <input type="time" required aria-label="{nombre}, hasta" bind:value={t.a} />
      <button type="button" class="btn" aria-label="Quitar horas de {nombre}" onclick={() => tramos.splice(i, 1)}>
        Quitar
      </button>
    </span>
  {:else}<span class="muted">{vacio}</span>{/each}
  {#if tramos.length < 4}
    <button
      type="button"
      class="btn"
      aria-label="Añadir horas a {nombre}"
      onclick={() => tramos.push(tramos.length ? { de: '', a: '' } : { de: '08:00', a: '16:00' })}
    >
      Añadir horas
    </button>
  {/if}
</div>

<style>
  .tramos {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 16px;
  }
  span {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  input {
    width: 7.5rem;
    padding-inline: 8px;
  }
</style>
