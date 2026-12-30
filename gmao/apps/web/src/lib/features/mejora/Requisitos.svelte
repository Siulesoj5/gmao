<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { FASES, METODOS, type Proyecto } from './proyectos.ts';

  /** Lo que la organización pide en cada fase para pasar a la siguiente, además de lo que ya pide el programa. */
  let lista = $state.raw<{ id: number; fase: Proyecto['fase']; texto: string }[]>([]);
  let fase = $state<Proyecto['fase']>('planificar');
  let texto = $state('');
  const form = new EstadoForm();
  const leer = async () => {
    lista = await api('GET', '/api/proyectos/requisitos');
  };
  $effect(() => void leer());
  const hacer = (que: () => Promise<unknown>) =>
    form.run(async () => {
      await que();
      await leer();
    });
</script>

<p class="muted">
  Para pasar de fase, el programa ya pide lo básico. Aquí se añade lo que vosotros pedís siempre, como una foto de antes
  o el visto bueno de alguien. Vale también para los proyectos que ya están en marcha.
</p>
{#each Object.entries(METODOS) as [m, { nombre, fases }] (m)}
  <h3>{nombre}</h3>
  {#each fases as f (f)}
    {@const suyos = lista.filter((x) => x.fase === f)}
    <div class="linea">
      <strong>{FASES[f].nombre}</strong>
      {#each suyos as x (x.id)}
        <span>
          {x.texto}
          <button
            class="btn sutil"
            type="button"
            disabled={form.ocupado}
            aria-label="Dejar de pedir {x.texto}"
            onclick={() => void hacer(() => api('DELETE', '/api/proyectos/requisitos/{id}', { params: { id: x.id } }))}
          >
            Quitar
          </button>
        </span>
      {:else}
        <span class="muted">Nada más</span>
      {/each}
    </div>
  {/each}
{/each}
<form
  onsubmit={(e) => {
    e.preventDefault();
    void hacer(async () => {
      await api('POST', '/api/proyectos/requisitos', { body: { fase, texto: texto.trim() } });
      texto = '';
    });
  }}
>
  <label>
    En la fase de
    <select bind:value={fase}>
      {#each Object.values(METODOS) as { nombre, fases } (nombre)}
        <optgroup label={nombre}>
          {#each fases as f (f)}<option value={f}>{FASES[f].nombre}</option>{/each}
        </optgroup>
      {/each}
    </select>
  </label>
  <label>
    Se pide <input required maxlength="160" placeholder="Foto de cómo estaba antes" bind:value={texto} />
  </label>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila"><button class="btn" disabled={form.ocupado}>Pedirlo</button></div>
</form>

<style>
  .linea {
    display: grid;
    gap: 4px;
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  form {
    display: grid;
    gap: 12px;
    max-width: 480px;
    margin: 16px 0;
  }
  label {
    display: grid;
    gap: 4px;
  }
</style>
