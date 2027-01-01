<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import { comoVa, RESULTADOS_CONTROL } from '#lib/features/calidad/controles.ts';
  import PlanesControl from '#lib/features/calidad/PlanesControl.svelte';
  import CabeceraCalidad from '#lib/features/mejora/CabeceraCalidad.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha } from '#lib/ui/formato.ts';

  /** Los controles hechos y por hacer, y los planes que dicen qué se comprueba. */
  const sesion = leerSesion();
  const lista = api('GET', '/api/controles');
  const enPlanes = $derived(page.url.searchParams.get('planes') === '1');
</script>

<CabeceraCalidad actual="controles">
  {#snippet herramientas()}
    {#if enPlanes}<a class="btn" href={resolve('/controles')}>Volver a los controles</a>
    {:else}
      <a class="btn" href="{resolve('/controles')}?planes=1">Planes de control</a>
      <a class="btn" href={resolve('/controles/estudios')}>Procesos que se siguen</a>
    {/if}
  {/snippet}
</CabeceraCalidad>
{#if enPlanes}
  <PlanesControl puede={sesion.puede('ordenes.planificar')} />
{:else}
  <Cargando promesa={lista}>
    {#snippet children(l)}
      <p class="resumen">
        <span><b>{l.filter((x) => x.estado === 'por_decidir').length}</b> por decidir</span>
        <span><b>{l.filter((x) => x.estado === 'abierto').length}</b> midiendo</span>
      </p>
      {#if l.length}
        <div class="tabla-ancha">
          <table>
            <thead>
              <tr><th>Control</th><th>De qué</th><th>Cómo ha salido</th><th>Cómo va</th><th>Quién midió</th></tr>
            </thead>
            <tbody>
              {#each l as x (x.id)}
                {@const va = comoVa(x)}
                <tr>
                  <td>
                    <a href={resolve('/controles/[id]', { id: String(x.id) })}>{x.plan}</a>
                    <span class="sub">N.º {x.referencia} · {fecha(x.creado)}</span>
                  </td>
                  <td>{x.orden_id ? `Orden ${x.orden_id}, ${x.activo}` : `Pedido ${x.pedido_id}, ${x.repuesto}`}</td>
                  <td>
                    {#if x.resultado}
                      <span class="chapa {RESULTADOS_CONTROL[x.resultado].tono}">
                        {RESULTADOS_CONTROL[x.resultado].nombre}
                      </span>
                    {:else}—{/if}
                  </td>
                  <td><span class="chapa {va.tono}">{va.nombre}</span></td>
                  <td>{x.inspector ?? '—'}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="muted">
          Todavía no hay ninguno. Se empiezan desde la orden de trabajo o desde el material por revisar, cuando hay un
          plan de control para ellos.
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
