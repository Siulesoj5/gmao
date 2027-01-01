<script lang="ts">
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import type { Campo } from './vista.ts';

  /** Los datos que la organización pide de más, para rellenarlos. */
  let {
    campos,
    valores = $bindable(),
    nueva = false,
  }: { campos: readonly Campo[]; valores: Record<number, string>; nueva?: boolean } = $props();
</script>

{#each campos as k (k.id)}
  {@const obligatorio = nueva && k.cuando === 'apuntar'}
  {@const puesto = valores[k.id] ?? ''}
  <label class:campo={nueva}>
    <span>{k.nombre}</span>
    {#if k.clase === 'lista' || k.clase === 'si_no'}
      <select required={obligatorio} value={puesto} onchange={(e) => (valores[k.id] = e.currentTarget.value)}>
        <option value="">Sin decir</option>
        {#if k.clase === 'si_no'}
          <option value="si">Sí</option><option value="no">No</option>
        {:else}
          {#if puesto && !k.opciones.includes(puesto)}<option value={puesto}>{puesto}</option>{/if}
          {#each k.opciones as o (o)}<option value={o}>{o}</option>{/each}
        {/if}
      </select>
    {:else if k.clase === 'fecha'}
      <CampoFecha required={obligatorio} bind:value={() => valores[k.id] ?? '', (v: string) => (valores[k.id] = v)} />
    {:else}
      <input
        required={obligatorio}
        maxlength="300"
        inputmode={k.clase === 'numero' ? 'decimal' : undefined}
        value={puesto}
        oninput={(e) => (valores[k.id] = e.currentTarget.value)}
      />
    {/if}
    {#if k.cuando === 'cerrar'}<small class="muted">Hace falta para cerrarla.</small>{/if}
  </label>
{/each}

<style>
  label:not(.campo) {
    display: grid;
    gap: 4px;
  }
</style>
