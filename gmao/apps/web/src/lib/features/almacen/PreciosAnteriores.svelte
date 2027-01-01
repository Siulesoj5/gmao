<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { euros, fecha, numero } from '#lib/ui/formato.ts';
  import { comoSeVende } from './compra.ts';

  /** Lo que ha pedido cada proveedor por el repuesto, desde cuándo y cuánto ha subido o bajado cada vez. */
  let { repuestoId, unidad }: { repuestoId: number; unidad: string } = $props();
  const precios = $derived(api('GET', '/api/almacen/repuestos/{id}/precios', { params: { id: repuestoId } }));
</script>

<Cargando promesa={precios}>
  {#snippet children(lista)}
    {#if lista.length}
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr>
              <th>Desde</th><th>Proveedor</th><th class="num">Precio</th><th class="num">Plazo</th>
              <th>De dónde sale</th>
            </tr>
          </thead>
          <tbody>
            {#each lista as x (x.id)}
              <tr>
                <td class="num">{fecha(x.desde)}</td>
                <td>
                  {x.proveedor}
                  {#if x.marca}<span class="muted">{x.marca}</span>{/if}
                </td>
                <td class="num">
                  {x.precio === null ? '—' : euros(x.precio)}
                  {#if x.cambio_pct}
                    <br /><small class:sube={x.cambio_pct > 0} class:baja={x.cambio_pct < 0}>
                      {x.cambio_pct > 0 ? 'sube' : 'baja'}
                      {numero(Math.abs(x.cambio_pct))} %
                    </small>
                  {/if}
                </td>
                <td class="num">
                  {x.plazo_dias === null ? '—' : `${x.plazo_dias} d`}
                  {#if x.lote !== 1}<br /><small class="muted">
                      {comoSeVende(x.envase, x.lote) ?? `de ${numero(x.lote)} en ${numero(x.lote)} ${unidad}`}
                    </small>{/if}
                </td>
                <td class="largo">
                  {x.origen || '—'}
                  {#if x.usuario}<br /><small class="muted">{x.usuario}</small>{/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <p class="muted">Todavía no se ha apuntado ningún precio ni plazo.</p>
    {/if}
  {/snippet}
</Cargando>

<style>
  .num {
    white-space: nowrap;
  }
  .largo {
    white-space: normal;
  }
  .sube {
    color: var(--warn);
  }
  .baja {
    color: var(--ok);
  }
</style>
