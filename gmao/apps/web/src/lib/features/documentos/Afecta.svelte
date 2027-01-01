<script lang="ts">
  import { api } from '#lib/api/client.ts';

  /** A qué afecta cambiar o retirar un documento, para saberlo antes de hacerlo. */
  let { id }: { id: number } = $props();
  const cuantas = (n: number, una: string, varias: string) => `${n} ${n === 1 ? una : varias}`;
  const datos = $derived(api('GET', '/api/documentos/{id}/afecta', { params: { id } }));
</script>

{#await datos then a}
  <p class="muted">
    Afecta a {cuantas(a.maquinas, 'máquina', 'máquinas')}{a.ordenes
      ? ` con ${cuantas(a.ordenes, 'trabajo abierto', 'trabajos abiertos')}`
      : ''}.
    {#if a.copias}Hay {cuantas(a.copias, 'copia', 'copias')} en papel sin recoger.{/if}
    {#if a.procesos || a.normas}
      Lo usan {[
        a.procesos ? cuantas(a.procesos, 'proceso de calidad', 'procesos de calidad') : '',
        a.normas ? cuantas(a.normas, 'ley o norma', 'leyes o normas') : '',
      ]
        .filter(Boolean)
        .join(' y ')}.
    {/if}
  </p>
{/await}
