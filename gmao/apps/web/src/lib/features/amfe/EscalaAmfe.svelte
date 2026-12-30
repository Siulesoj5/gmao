<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { EJES, type Eje, type Escala } from './vista.ts';

  /** Con qué se puntúa: qué significa cada número y desde cuándo hay que hacer algo. */
  let { escala, puede, alGuardar }: { escala: Escala; puede: boolean; alGuardar: () => void } = $props();
  const e0 = untrack(() => escala);
  let e = $state(structuredClone($state.snapshot(e0)));
  const form = new EstadoForm();
  function guardar(ev: SubmitEvent) {
    ev.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/amfes/escala', { body: $state.snapshot(e) });
      avisos.ok('Guardada. Vale para los nuevos.');
      alGuardar();
    });
  }
</script>

<p class="muted">
  Se multiplican los tres números. Lo que da sirve para ordenar, no para medir: 100 no es el doble de malo que 50. Los
  que ya están hechos siguen con la escala que tenían.
</p>
<form onsubmit={guardar}>
  {#each Object.entries(EJES) as [k, nombre] (k)}
    {@const eje = k as Eje}
    <fieldset disabled={!puede}>
      <legend>{nombre}</legend>
      {#each e[eje].keys() as i (i)}
        <div class="nivel">
          <input type="number" min="1" max="10" required aria-label="Puntos" bind:value={e[eje][i]!.valor} />
          <input required maxlength="200" aria-label="Qué significa" bind:value={e[eje][i]!.texto} />
          {#if puede && e[eje].length > 2}
            <button class="btn sutil" type="button" onclick={() => e[eje].splice(i, 1)}>Quitar</button>
          {/if}
        </div>
      {/each}
      {#if puede && e[eje].length < 10}
        <button
          class="btn sutil"
          type="button"
          onclick={() => e[eje].push({ valor: Math.min(10, e[eje].at(-1)!.valor + 1), texto: '' })}
        >
          Añadir un nivel
        </button>
      {/if}
    </fieldset>
  {/each}
  <label>
    Hay que hacer algo desde
    <input type="number" min="1" max="1000" required disabled={!puede} bind:value={e.limite_npr} />
  </label>
  <label>
    Y siempre que la gravedad sea al menos
    <input type="number" min="1" max="10" required disabled={!puede} bind:value={e.limite_gravedad} />
  </label>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  {#if puede}<div><button class="btn primario" disabled={form.ocupado}>Guardar</button></div>{/if}
</form>

<style>
  form {
    display: grid;
    gap: 16px;
    max-width: 640px;
  }
  fieldset {
    border: 0;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 8px;
    justify-items: start;
  }
  legend {
    font-weight: 600;
    margin-bottom: 6px;
  }
  .nivel {
    display: flex;
    gap: 8px;
    width: 100%;
  }
  .nivel > input:last-of-type {
    flex: 1;
    min-width: 0;
  }
  label {
    display: grid;
    gap: 4px;
  }
</style>
