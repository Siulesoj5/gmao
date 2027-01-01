<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Las horas que se pagan de más: extra, de noche, en festivo. Cada empresa pone las de su convenio. */
  type Clase = Respuesta<'/api/clases-hora'>['clases'][number];
  let version = $state(0);
  const datos = $derived.by(() => {
    void version;
    return api('GET', '/api/clases-hora');
  });
  /** La que se cambia; 0 es una nueva. */
  let edita = $state<number | null>(null);
  let nombre = $state('');
  let recargo = $state<number | null>(null);
  const form = new EstadoForm();

  function abrir(x: Clase | null) {
    [edita, nombre, recargo] = [x?.id ?? 0, x?.nombre ?? '', x?.recargo_pct ?? null];
  }
  const guardar = (retirada: boolean) =>
    form.run(async () => {
      const body = { nombre: nombre.trim(), recargo_pct: recargo ?? 0 };
      if (edita) await api('PUT', '/api/clases-hora/{id}', { params: { id: edita }, body: { ...body, retirada } });
      else await api('POST', '/api/clases-hora', { body });
      avisos.ok(retirada ? 'Ya no se pueden elegir' : 'Horas guardadas');
      edita = null;
      version++;
    });
</script>

<section class="hoja">
  <h2>Horas que se pagan de más</h2>
  <p class="muted">
    Salen para elegir al apuntar horas en una orden. El recargo se suma a lo que cuesta la hora de la persona.
  </p>
  <Cargando promesa={datos}>
    {#snippet children(d)}
      <ul>
        {#each d.clases as x (x.id)}
          <li class:retirada={x.retirada}>
            <span>{x.nombre}{x.retirada ? ' (ya no se usan)' : ''}</span>
            {#if x.recargo_pct !== null}<span class="num">+{numero(x.recargo_pct)} %</span>{/if}
            {#if d.puede}
              <button class="btn sutil" type="button" aria-label="Cambiar «{x.nombre}»" onclick={() => abrir(x)}>
                Cambiar
              </button>
            {/if}
          </li>
        {:else}
          <li class="muted">Ninguna: todas las horas cuestan lo mismo.</li>
        {/each}
      </ul>
      {#if edita !== null}
        <form
          onsubmit={(e) => {
            e.preventDefault();
            void guardar(false);
          }}
        >
          <label>Nombre <input required maxlength="60" placeholder="Extra" bind:value={nombre} /></label>
          <label>
            Recargo (%)
            <input required type="number" min="0" max="500" step="0.01" bind:value={recargo} />
          </label>
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Guardar</button>
            {#if edita}
              <button class="btn" type="button" disabled={form.ocupado} onclick={() => guardar(true)}>
                Dejar de usarlas
              </button>
            {/if}
            <button class="btn sutil" type="button" onclick={() => (edita = null)}>Cancelar</button>
          </div>
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
        </form>
      {:else if d.puede}
        <button class="btn" type="button" onclick={() => abrir(null)}>Añadir unas horas</button>
      {/if}
    {/snippet}
  </Cargando>
</section>

<style>
  h2 {
    margin: 0;
    font-size: 16px;
  }
  ul {
    list-style: none;
    margin: 0 0 10px;
    padding: 0;
  }
  li {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 6px 0;
    border-bottom: 1px solid var(--border);
  }
  li span:first-child {
    flex: 1;
  }
  .retirada {
    color: var(--muted);
  }
  form {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 12px;
  }
  form label {
    display: grid;
    gap: 4px;
  }
</style>
