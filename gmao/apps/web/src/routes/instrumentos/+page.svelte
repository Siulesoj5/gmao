<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import FormInstrumento from '#lib/features/instrumentos/FormInstrumento.svelte';
  import { APTITUD, rango, sirve } from '#lib/features/instrumentos/vista.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CabeceraCalidad from '#lib/features/mejora/CabeceraCalidad.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha } from '#lib/ui/formato.ts';
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';

  /** Los aparatos con los que se mide y si hoy se puede confiar en ellos. */
  const sesion = leerSesion();
  const nuevo = new PaginaAlta('instrumento');
  const lista = api('GET', '/api/instrumentos');
  let buscar = $state('');
</script>

{#if nuevo.abierta}
  <FormInstrumento
    alGuardar={(id) => goto(resolve('/instrumentos/[id]', { id: String(id) }), { replace: true })}
    alCancelar={() => nuevo.cerrar()}
  />
{:else}
  <CabeceraCalidad actual="instrumentos">
    {#snippet herramientas()}
      <input type="search" placeholder="Buscar aparato" aria-label="Buscar" bind:value={buscar} />
      {#if sesion.puede('preventivo.gestionar')}
        <button class="btn primario" type="button" onclick={() => nuevo.abrir()}>
          <Icono nombre="plus" tamano={15} />Añadir
        </button>
      {/if}
    {/snippet}
  </CabeceraCalidad>
  <Cargando promesa={lista}>
    {#snippet children(l)}
      {@const q = buscar.trim().toLowerCase()}
      {@const visibles = l.filter((x) => `${x.codigo} ${x.nombre} ${x.numero_serie}`.toLowerCase().includes(q))}
      {@const usables = l.filter((x) => sirve(x)).length}
      {@const parados = l.filter((x) => ['pendiente', 'vencido', 'no_apto'].includes(x.aptitud)).length}
      <p class="resumen">
        <span><b>{usables}</b> se pueden usar</span>
        <span class:alerta={parados > 0}><b>{parados}</b> no, hasta calibrarlos</span>
      </p>
      {#if visibles.length}
        <div class="tabla-ancha">
          <table>
            <thead><tr><th>Aparato</th><th>Cómo está</th><th>Caduca</th><th>Mide</th><th>Lo guarda</th></tr></thead>
            <tbody>
              {#each visibles as x (x.id)}
                <tr>
                  <td>
                    <a href={resolve('/instrumentos/[id]', { id: String(x.id) })}>{x.codigo}</a>
                    <span class="sub">{x.nombre}{x.es_patron ? ' · Patrón' : ''}</span>
                  </td>
                  <td><span class="chapa {APTITUD[x.aptitud].tono}">{APTITUD[x.aptitud].nombre}</span></td>
                  <td>{x.vence ? fecha(x.vence) : '—'}</td>
                  <td>{x.magnitud_nombre}<span class="sub">{rango(x)}</span></td>
                  <td>{x.custodio ?? '—'}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="muted">
          {l.length
            ? 'Ninguno se llama así.'
            : 'Todavía no hay ninguno. Añade los calibres, micrómetros o medidores de vibración con los que se mide, y aquí verás si se puede confiar en ellos.'}
        </p>
      {/if}
    {/snippet}
  </Cargando>
{/if}

<style>
  .sub {
    display: block;
    color: var(--muted);
    font-size: 13px;
  }
</style>
