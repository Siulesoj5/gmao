<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Las fichas empezadas y sin dar de alta. Si no hay, no se enseña. */
  type AMedias = Respuesta<'/api/activos/borradores'>[number];
  let { abrir }: { abrir: (x: AMedias) => void } = $props();
  let vez = $state(0);
  const datos = $derived((void vez, api('GET', '/api/activos/borradores').catch(() => [])));
  let quitando = $state(0);
  const form = new EstadoForm();
  const quitar = (x: AMedias) =>
    void form.run(async () => {
      await api('DELETE', '/api/activos/borradores/{borrador}', { params: { borrador: x.id } });
      avisos.ok('Borrada');
      vez++;
    });
</script>

{#await datos then lista}
  {#if lista.length}
    <details open>
      <summary>{lista.length === 1 ? 'Una máquina a medias' : `${lista.length} máquinas a medias`}</summary>
      <p class="muted">No cuentan como máquinas hasta que se dan de alta.</p>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <ul>
        {#each lista as x (x.id)}
          <li>
            <span>{x.nombre} <span class="muted">{fechaHora(x.cambiado)}{x.quien ? ` · ${x.quien}` : ''}</span></span>
            <button class="btn sutil" type="button" onclick={() => abrir(x)}>Seguir</button>
            {#if quitando === x.id}
              <button class="btn peligro" type="button" disabled={form.ocupado} onclick={() => quitar(x)}>
                Sí, borrarla
              </button>
            {:else}
              <button class="btn sutil" type="button" onclick={() => (quitando = x.id)}>Borrar</button>
            {/if}
          </li>
        {/each}
      </ul>
    </details>
  {/if}
{/await}

<style>
  details {
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 10px 14px;
    margin-bottom: 14px;
  }
  summary {
    cursor: pointer;
  }
  p {
    margin: 8px 0 0;
  }
  ul {
    display: grid;
    gap: 6px;
    margin: 10px 0 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  li > span {
    flex: 1 1 220px;
  }
</style>
