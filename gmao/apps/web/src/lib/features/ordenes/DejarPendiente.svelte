<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { fechaLocal } from '#lib/ui/formato.ts';
  import type { Pendiente } from './etiquetas.ts';

  /** Al validar una orden, lo que queda por hacer: qué, quién y para cuándo. */
  let { lista = $bindable() }: { lista: Pendiente[] } = $props();
  const personas = $derived(
    lista.length
      ? api('GET', '/api/turnos').then((t) => t.personas)
      : Promise.resolve([] as { id: number; nombre: string }[]),
  );
</script>

{#if lista.length}
  <fieldset>
    <legend>Lo que queda pendiente</legend>
    <p class="muted">La orden se cierra y a cada persona le llega lo suyo. Si se pasa la fecha, os avisa.</p>
    {#each lista as x, i (x)}
      <div class="una">
        <label class="campo que">
          <span>Qué</span>
          <input maxlength="300" placeholder="Pintar la protección" bind:value={x.que} />
        </label>
        <label class="campo">
          <span>Quién se encarga</span>
          <select bind:value={x.responsable_id}>
            <option value={0}>Elige…</option>
            {#await personas then l}{#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
          </select>
        </label>
        <label class="campo">
          <span>Para cuándo</span>
          <CampoFecha min={fechaLocal()} bind:value={x.limite} />
        </label>
        <button class="btn sutil" type="button" onclick={() => lista.splice(i, 1)}>Quitar</button>
      </div>
    {/each}
  </fieldset>
{/if}
{#if lista.length < 10}
  <p>
    <button class="btn" type="button" onclick={() => lista.push({ que: '', responsable_id: 0, limite: '' })}>
      {lista.length ? 'Otra cosa pendiente' : 'Está bien, pero queda algo pendiente'}
    </button>
  </p>
{/if}

<style>
  fieldset {
    display: grid;
    gap: 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 12px;
    min-width: 0;
  }
  fieldset p {
    margin: 0;
  }
  .una {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: end;
  }
  .que {
    flex: 1 1 100%;
  }
</style>
