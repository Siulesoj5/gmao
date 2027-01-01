<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { entra, type Filtro, FILTROS, NIVELES, noCuadra, ordenar } from '#lib/features/almacen/importancia.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { descargarCsv, fecha, fechaLocal, numero } from '#lib/ui/formato.ts';

  /** Cuánto importa cada repuesto en las máquinas en las que va, y en cuáles falta mirarlo. */
  const datos = api('GET', '/api/almacen/importancia');
  const hoy = fechaLocal();
  let filtro = $state<Filtro>('todos');
  let busca = $state('');
</script>

<h1>Los más importantes</h1>
<p class="muted">
  Qué repuestos no pueden faltar. Se dice en la ficha de cada uno, máquina por máquina: qué pasa si falla, si hay un
  apaño y cuánto tarda en llegar. Cuenta la importancia más alta de todas sus máquinas.
</p>
<Cargando promesa={datos}>
  {#snippet children(todas)}
    {@const filas = ordenar(todas).filter(
      (f) => entra(f, filtro, hoy) && `${f.codigo} ${f.descripcion}`.toLowerCase().includes(busca.trim().toLowerCase()),
    )}
    {#if !todas.length}
      <p class="muted">Ningún repuesto tiene dicho en qué máquina va. Se dice en su ficha.</p>
    {:else}
      <div class="fila filtros">
        <input type="search" aria-label="Buscar" placeholder="Buscar" bind:value={busca} />
        <select aria-label="Cuáles" bind:value={filtro}>
          {#each Object.entries(FILTROS) as [k, v] (k)}
            <option value={k}>{v} ({todas.filter((f) => entra(f, k as Filtro, hoy)).length})</option>
          {/each}
        </select>
        <button
          class="btn"
          type="button"
          onclick={() =>
            descargarCsv(
              'importancia-de-repuestos.csv',
              [
                'Código',
                'Descripción',
                'Importancia',
                'Máquinas',
                'Sin mirar',
                'Crítico en la ficha',
                'Stock crítico',
                'Recomendado',
                'Volver a mirar',
              ],
              filas.map((f) => [
                f.codigo,
                f.descripcion,
                f.nivel ?? '',
                f.maquinas,
                f.sin_mirar,
                f.critico ? 'Sí' : 'No',
                f.stock_critico,
                f.recomendado,
                f.revisar ?? '',
              ]),
            )}
        >
          Hoja de cálculo
        </button>
      </div>
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr><th>Repuesto</th><th>Importancia</th><th class="num">Siempre</th><th>Qué falta</th></tr>
          </thead>
          <tbody>
            {#each filas as f (f.id)}
              <tr>
                <td>
                  <a href="{resolve('/almacen/[id]', { id: String(f.id) })}#importancia">{f.codigo}</a>
                  <span class="muted">{f.descripcion}</span>
                </td>
                <td>
                  {#if f.nivel}<span class="chapa {NIVELES[f.nivel].tono}">{NIVELES[f.nivel].nombre.slice(12)}</span>
                  {:else}<span class="muted">Sin mirar</span>{/if}
                </td>
                <td class="num">{f.stock_critico ? `${numero(f.stock_critico)} ${f.unidad}` : '—'}</td>
                <td class="largo">
                  {#if f.propuestas}<span>Hay una propuesta por decidir.</span>{/if}
                  {#if f.nivel && f.sin_mirar}<span>Sin mirar en {f.sin_mirar} de {f.maquinas} máquinas.</span>{/if}
                  {#if f.revisar && f.revisar <= hoy}<span>Toca volver a mirarlo ({fecha(f.revisar)}).</span>{/if}
                  {#if noCuadra(f)}
                    <span>
                      {f.nivel === 'alta'
                        ? `Conviene tener siempre ${numero(f.recomendado)} ${f.unidad}.`
                        : 'Está marcado como crítico.'}
                    </span>
                  {/if}
                </td>
              </tr>
            {:else}
              <tr><td colspan="4" class="muted">No hay ninguno.</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/if}
  {/snippet}
</Cargando>

<style>
  .filtros {
    flex-wrap: wrap;
    margin-bottom: 12px;
  }
  .filtros input {
    flex: 1 1 200px;
    min-width: 0;
  }
  td .muted,
  .largo {
    white-space: normal;
  }
  .largo {
    min-width: 210px;
  }
  td .chapa {
    text-transform: capitalize;
  }
  .largo span {
    display: block;
  }
  .num {
    white-space: nowrap;
  }
</style>
