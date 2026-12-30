<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { GRAFICOS } from '#lib/features/calidad/estudios.ts';
  import FormEstudio from '#lib/features/calidad/FormEstudio.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CabeceraCalidad from '#lib/features/mejora/CabeceraCalidad.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha } from '#lib/ui/formato.ts';

  /** Los procesos que se siguen con gráficas, para ver si se desvían antes de que salgan piezas malas. */
  const sesion = leerSesion();
  const lista = api('GET', '/api/estudios');
  let nuevo = $state(false);
</script>

<CabeceraCalidad actual="controles">
  {#snippet herramientas()}
    {#if sesion.puede('ordenes.planificar') && !nuevo}
      <button class="btn primario" type="button" onclick={() => (nuevo = true)}>
        <Icono nombre="plus" tamano={15} />Seguir un proceso
      </button>
    {/if}
    <a class="btn" href={resolve('/controles')}>Volver a los controles</a>
  {/snippet}
</CabeceraCalidad>
{#if nuevo}
  <FormEstudio
    alGuardar={(id) => void goto(resolve('/controles/estudios/[id]', { id: String(id) }))}
    alCancelar={() => (nuevo = false)}
  />
{:else}
  <Cargando promesa={lista}>
    {#snippet children(l)}
      {#if l.length}
        <div class="tabla-ancha">
          <table>
            <thead><tr><th>Proceso</th><th>Qué se sigue</th><th>Cómo</th><th>Puntos</th><th>Último</th></tr></thead>
            <tbody>
              {#each l as x (x.id)}
                <tr>
                  <td>
                    <a href={resolve('/controles/estudios/[id]', { id: String(x.id) })}>{x.nombre}</a>
                    {#if x.archivado}<span class="chapa gris">Archivado</span>{/if}
                  </td>
                  <td>{[x.caracteristica, x.activo].filter(Boolean).join(', ')}</td>
                  <td>{GRAFICOS[x.grafico].nombre}</td>
                  <td>{x.puntos}</td>
                  <td>{x.ultimo ? fecha(x.ultimo) : '—'}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="muted">
          Todavía no se sigue ninguno. Con las medidas de los controles se dibuja una gráfica que avisa cuando algo
          cambia, aunque las piezas todavía salgan bien.
        </p>
      {/if}
    {/snippet}
  </Cargando>
{/if}
