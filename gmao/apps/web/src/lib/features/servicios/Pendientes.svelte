<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { descargarCsv, fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { PENDIENTES } from './vista.ts';

  /** Todo lo que hay sin terminar con los proveedores, lo atrasado primero. */
  let { buscar = '' }: { buscar?: string } = $props();
  const datos = api('GET', '/api/externos/pendientes');
  let clase = $state('');
</script>

<Cargando promesa={datos}>
  {#snippet children(todo)}
    {@const q = buscar.trim().toLowerCase()}
    {@const clases = [...new Set(todo.map((x) => x.clase))]}
    {@const lista = todo.filter(
      (x) => (!clase || x.clase === clase) && `${x.proveedor} ${x.que}`.toLowerCase().includes(q),
    )}
    {#if todo.length}
      <div class="fila">
        <label>
          Qué enseñar
          <select bind:value={clase}>
            <option value="">Todo ({todo.length})</option>
            {#each clases as k (k)}
              <option value={k}>{PENDIENTES[k]} ({todo.filter((x) => x.clase === k).length})</option>
            {/each}
          </select>
        </label>
        <button
          class="btn"
          type="button"
          onclick={() =>
            descargarCsv(
              `proveedores-${fechaLocal()}.csv`,
              ['Proveedor', 'Qué falta', 'De qué', 'Fecha', 'Atrasado'],
              lista.map((x) => [x.proveedor, PENDIENTES[x.clase], x.que, x.fecha, x.tarde ? 'Sí' : 'No']),
            )}
        >
          Descargar
        </button>
      </div>
      <div class="tabla-ancha">
        <table>
          <thead><tr><th>Proveedor</th><th>Qué falta</th><th>De qué</th><th>Fecha</th></tr></thead>
          <tbody>
            {#each lista as x, i (i)}
              <tr>
                <td>{x.proveedor}</td>
                <td>{PENDIENTES[x.clase]}</td>
                <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- la ruta la da el servidor -->
                <td><a href={x.ruta}>{x.que}</a></td>
                <td>
                  {x.fecha ? fecha(x.fecha) : '—'}
                  {#if x.tarde}<span class="chapa alerta">Atrasado</span>{/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <p class="muted">No hay nada entre manos con los proveedores.</p>
    {/if}
  {/snippet}
</Cargando>

<style>
  .fila {
    flex-wrap: wrap;
    align-items: end;
    margin: 12px 0;
  }
  label {
    display: grid;
    gap: 4px;
  }
</style>
