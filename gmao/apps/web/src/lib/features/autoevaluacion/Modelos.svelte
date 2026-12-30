<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import type { Modelo } from './vista.ts';

  /** Con qué se evalúa: los criterios, cuánto pesa cada uno y qué se pregunta. */
  let { datos, alGuardar }: { datos: Respuesta<'/api/autoevaluaciones/modelos'>; alGuardar: () => void } = $props();
  let e = $state<Omit<Modelo, 'id' | 'numero'> | null>(null);
  const form = new EstadoForm();
  const abrir = (m: Modelo) => {
    const { como, resultados, criterios } = structuredClone(m);
    e = { nombre: m.id === null ? '' : m.nombre, como, resultados, criterios };
    form.error = '';
  };
  const suma = (l: readonly { peso: number }[]) => l.reduce((s, x) => s + (Number(x.peso) || 0), 0);
  function guardar(ev: SubmitEvent) {
    ev.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/autoevaluaciones/modelos', { body: $state.snapshot(e)! });
      avisos.ok('Guardado. Vale para las nuevas.');
      e = null;
      alGuardar();
    });
  }
</script>

{#snippet lista(titulo: string, l: string[])}
  <fieldset>
    <legend>{titulo}</legend>
    {#each l.keys() as i (i)}
      <div class="fila">
        <input required maxlength="160" aria-label="Pregunta" bind:value={l[i]} />
        {#if l.length > 1}<button class="btn sutil" type="button" onclick={() => l.splice(i, 1)}>Quitar</button>{/if}
      </div>
    {/each}
    {#if l.length < 6}<button class="btn sutil" type="button" onclick={() => l.push('')}>
        Añadir una pregunta
      </button>{/if}
  </fieldset>
{/snippet}

{#if e}
  {@const m = e}
  <form onsubmit={guardar}>
    <label>
      Nombre
      <input required maxlength="80" placeholder="El de nuestra empresa" bind:value={m.nombre} />
      <span class="muted">Con un nombre que ya está, se guarda como otra versión. Las hechas siguen con la suya.</span>
    </label>
    {@render lista('Qué se pregunta de lo que se hace', m.como)}
    {@render lista('Qué se pregunta de lo que se consigue', m.resultados)}
    <fieldset>
      <legend>Criterios, que suman {suma(m.criterios)}</legend>
      {#each m.criterios.keys() as i (i)}
        {@const k = m.criterios[i]!}
        <div class="criterio">
          <input class="corto" required maxlength="10" aria-label="Código" bind:value={k.codigo} />
          <input required maxlength="160" aria-label="Nombre del criterio" bind:value={k.nombre} />
          <input class="corto" type="number" min="1" max="1000" required aria-label="Peso" bind:value={k.peso} />
          <select aria-label="De qué va" bind:value={k.tipo}>
            <option value="como">Lo que se hace</option>
            <option value="resultados">Lo que se consigue</option>
          </select>
          <input class="ancho" maxlength="500" aria-label="Qué se mira" placeholder="Qué se mira" bind:value={k.guia} />
          {#if m.criterios.length > 1}
            <button class="btn sutil" type="button" onclick={() => m.criterios.splice(i, 1)}>Quitar</button>
          {/if}
        </div>
      {/each}
      {#if m.criterios.length < 40}
        <button
          class="btn sutil"
          type="button"
          onclick={() => m.criterios.push({ codigo: '', nombre: '', guia: '', peso: 100, tipo: 'como' })}
        >
          Añadir un criterio
        </button>
      {/if}
    </fieldset>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Guardar</button>
      <button class="btn sutil" type="button" onclick={() => (e = null)}>Cancelar</button>
    </div>
  </form>
{:else}
  <p class="muted">
    El del programa sigue los capítulos de la ISO 9001, con pesos propuestos. Si usáis otro, como el EFQM, escribid aquí
    sus criterios y sus pesos.
  </p>
  {#each datos.modelos as m (m.id)}
    <details>
      <summary>{m.nombre}{m.numero ? `, versión ${m.numero}` : ''} ({m.criterios.length} criterios)</summary>
      <ul>
        {#each m.criterios as k (k.codigo)}<li>{k.codigo}. {k.nombre}: {k.peso} de {suma(m.criterios)}</li>{/each}
      </ul>
      {#if datos.puede}
        <button class="btn" type="button" onclick={() => abrir(m)}>
          {m.id === null ? 'Hacer uno partiendo de este' : 'Cambiarlo'}
        </button>
      {/if}
    </details>
  {/each}
{/if}

<style>
  form {
    display: grid;
    gap: 18px;
    max-width: 760px;
  }
  label {
    display: grid;
    gap: 4px;
  }
  fieldset {
    display: grid;
    gap: 8px;
    justify-items: start;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    margin-bottom: 6px;
    font-weight: 600;
  }
  fieldset .fila {
    width: 100%;
    flex-wrap: nowrap;
  }
  fieldset .fila input {
    flex: 1;
    min-width: 0;
  }
  .criterio {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    width: 100%;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--border);
  }
  .criterio input {
    flex: 1 1 200px;
    min-width: 0;
  }
  .criterio .corto {
    flex: 0 1 80px;
  }
  .criterio input[type='number'] {
    flex: 0 0 130px;
  }
  .criterio select {
    flex: 0 1 180px;
  }
  .criterio .ancho {
    flex-basis: 70%;
  }
  details {
    padding: 12px 0;
    border-bottom: 1px solid var(--border);
  }
</style>
