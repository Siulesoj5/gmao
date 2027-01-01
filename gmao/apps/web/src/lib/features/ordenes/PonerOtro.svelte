<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** De lo previsto para la orden, lo que no hay en el almacén y qué se puede poner en su lugar. */
  type Falta = Respuesta<'/api/ordenes/{id}/equivalentes'>[number];
  let { ordenId, puedeCambiar, alCambiar }: { ordenId: number; puedeCambiar: boolean; alCambiar: () => void } =
    $props();
  const params = $derived({ id: ordenId });
  const faltan = $derived(api('GET', '/api/ordenes/{id}/equivalentes', { params }));
  let ocupado = $state(false);
  async function usar(f: Falta, e: Falta['equivalentes'][number]) {
    ocupado = true;
    try {
      await api('POST', '/api/ordenes/{id}/equivalentes', {
        params,
        body: { repuesto_id: f.repuesto_id, equivalente_id: e.id, condiciones: e.condiciones },
      });
      avisos.ok(`Reservado ${e.codigo} en lugar de ${f.codigo}`);
      alCambiar();
    } catch (err) {
      avisos.error(mensajeDeError(err));
    } finally {
      ocupado = false;
    }
  }
</script>

<Cargando promesa={faltan} callado>
  {#snippet children(l)}
    {#each l as f (f.repuesto_id)}
      <div class="panel">
        <p>
          De {f.codigo} hacen falta {numero(f.pide, 2)}
          {f.unidad} y {f.hay ? `hay ${numero(f.hay, 2)}` : 'no hay'}. Se puede poner:
        </p>
        <ul>
          {#each f.equivalentes as e (e.id)}
            <li>
              <span>
                <a href={resolve('/almacen/[id]', { id: String(e.id) })}>{e.codigo}</a> · {e.descripcion}
                <span class="muted">hay {numero(e.disponible, 2)}{e.hueco ? ` en ${e.hueco}` : ''}</span>
                {#if e.condiciones}<br /><strong>Condiciones:</strong> {e.condiciones}{/if}
              </span>
              {#if puedeCambiar}
                <button class="btn" type="button" disabled={ocupado} onclick={() => usar(f, e)}>
                  {e.condiciones ? 'Acepto las condiciones y lo uso' : 'Usar este'}
                </button>
              {/if}
            </li>
          {/each}
        </ul>
      </div>
    {/each}
  {/snippet}
</Cargando>

<style>
  .panel {
    margin: 12px 0;
  }
  p {
    margin: 0 0 8px;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
  }
</style>
