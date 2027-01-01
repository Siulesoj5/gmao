<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { numero } from '#lib/ui/formato.ts';

  /** Lo que hay en un hueco del almacén: lo que se abre al leer su etiqueta. */
  const almacen_id = $derived(Number(page.url.searchParams.get('almacen')) || 0);
  const hueco = $derived(page.url.searchParams.get('hueco') ?? '');
  const datos = $derived(api('GET', '/api/almacen/huecos/contenido', { query: { almacen_id, hueco } }));
</script>

<Cargando promesa={datos}>
  {#snippet children(d)}
    <h1>Hueco {d.hueco}</h1>
    <p class="muted">{d.almacen}</p>
    {#if d.repuestos.length}
      <table>
        <thead><tr><th>Repuesto</th><th class="num">Hay</th></tr></thead>
        <tbody>
          {#each d.repuestos as r (r.id)}
            <tr>
              <td>
                <a href={resolve('/almacen/[id]', { id: String(r.id) })}>{r.codigo}</a>
                <span class="muted">{r.descripcion}</span>
              </td>
              <td class="num">{numero(r.cantidad)} {r.unidad}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {:else}<p>Aquí no hay nada guardado.</p>{/if}
    <p><a href={resolve('/almacen/leer')}>Leer otro código</a></p>
  {/snippet}
</Cargando>

<style>
  td,
  td .muted {
    white-space: normal;
  }
  .num {
    white-space: nowrap;
  }
</style>
