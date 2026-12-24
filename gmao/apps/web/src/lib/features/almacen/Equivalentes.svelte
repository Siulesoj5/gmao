<script lang="ts">
  import { untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * «Equivalentes»: otros repuestos que sirven igual (otra marca, otra referencia). La relación vale en los dos
   * sentidos. En la lista de compra, si un equivalente tiene existencias, se avisa antes de pedir.
   */
  let { repuestoId, puedeCambiar }: { repuestoId: number; puedeCambiar: boolean } = $props();

  let version = $state(0);
  const equivalentes = $derived.by(() => {
    void version;
    return api('GET', '/api/almacen/repuestos/{id}/equivalentes', { params: { id: repuestoId } });
  });
  const catalogo = untrack(() => puedeCambiar)
    ? api('GET', '/api/almacen/repuestos').then((l) => l.filter((r) => r.activo))
    : Promise.resolve([]);

  let editando = $state(false);
  let elegidos = $state<number[]>([]);
  let nuevo = $state(0);
  const form = new EstadoForm();

  function guardar() {
    void form.run(async () => {
      await api('PUT', '/api/almacen/repuestos/{id}/equivalentes', {
        params: { id: repuestoId },
        body: { repuestos: elegidos },
      });
      avisos.ok('Equivalentes guardados');
      editando = false;
      version++;
    });
  }
</script>

<section aria-labelledby="equivalentes">
  {#await equivalentes then lista}
    <h2 class="doc-seccion" id="equivalentes">
      <Icono nombre="arrow-left-right" tamano={17} />Equivalentes <span class="n">{lista.length}</span>
      {#if puedeCambiar && !editando}
        <button
          class="btn sutil peq"
          type="button"
          onclick={() => {
            elegidos = lista.map((e) => e.id);
            editando = true;
          }}
        >
          Cambiar
        </button>
      {/if}
    </h2>
    {#if editando}
      {#await catalogo then todos}
        <ul class="propiedades lista">
          {#each elegidos as id (id)}
            {@const r = todos.find((x) => x.id === id)}
            <li>
              {r ? `${r.codigo} · ${r.descripcion}` : id}
              <button
                class="btn sutil peq"
                type="button"
                aria-label="Quitar {r?.descripcion ?? 'este repuesto'}"
                onclick={() => (elegidos = elegidos.filter((x) => x !== id))}
              >
                Quitar
              </button>
            </li>
          {:else}
            <li class="muted">Ninguno.</li>
          {/each}
        </ul>
        <div class="fila-campos">
          <label class="campo">
            <span>Añadir un equivalente</span>
            <select bind:value={nuevo}>
              <option value={0}>Elige un repuesto…</option>
              {#each todos.filter((x) => x.id !== repuestoId && !elegidos.includes(x.id)) as r (r.id)}
                <option value={r.id}>{r.codigo} · {r.descripcion}{r.fabricante ? ` (${r.fabricante})` : ''}</option>
              {/each}
            </select>
          </label>
          <button
            class="btn"
            type="button"
            disabled={!nuevo}
            onclick={() => {
              elegidos = [...elegidos, nuevo];
              nuevo = 0;
            }}
          >
            Añadir
          </button>
        </div>
      {/await}
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <p class="fila">
        <button class="btn primario" type="button" disabled={form.ocupado} onclick={guardar}>Guardar</button>
        <button class="btn sutil" type="button" onclick={() => (editando = false)}>Cancelar</button>
      </p>
    {:else if lista.length}
      <ul class="propiedades lista">
        {#each lista as e (e.id)}
          <li>
            <a href={resolve('/almacen/[id]', { id: String(e.id) })}>{e.descripcion}</a>
            <span class="muted">{e.codigo}{e.fabricante ? ` · ${e.fabricante}` : ''}</span>
            <span class="sub">{numero(e.disponible)} {e.unidad} disponibles{e.hueco ? ` · ${e.hueco}` : ''}</span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="muted">Ninguno. Si otra marca o referencia sirve igual, añádela para que se avise antes de pedir.</p>
    {/if}
  {/await}
</section>
