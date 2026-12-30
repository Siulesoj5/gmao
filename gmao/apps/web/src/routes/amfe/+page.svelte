<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import EscalaAmfe from '#lib/features/amfe/EscalaAmfe.svelte';
  import FormAmfe from '#lib/features/amfe/FormAmfe.svelte';
  import { ESTADOS } from '#lib/features/amfe/vista.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CabeceraCalidad from '#lib/features/mejora/CabeceraCalidad.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';

  /** Qué puede fallar en cada máquina o trabajo, pensado antes de que falle. */
  const puede = leerSesion().puede('ordenes.planificar');
  const nuevo = new PaginaAlta('amfe');
  const lista = api('GET', '/api/amfes');
  const enEscala = $derived(page.url.searchParams.get('escala') === '1');
  let version = $state(0);
  const escala = $derived((void version, enEscala ? api('GET', '/api/amfes/escala') : null));
  const hoy = fechaLocal();
</script>

<CabeceraCalidad actual="amfe">
  {#snippet herramientas()}
    {#if enEscala}<a class="btn" href={resolve('/amfe')}>Volver</a>
    {:else if !nuevo.abierta}
      <a class="btn" href="{resolve('/amfe')}?escala=1">Cómo se puntúa</a>
      {#if puede}
        <button class="btn primario" type="button" onclick={() => nuevo.abrir()}>
          <Icono nombre="plus" tamano={15} />Empezar uno
        </button>
      {/if}
    {/if}
  {/snippet}
</CabeceraCalidad>
{#if nuevo.abierta}
  <FormAmfe
    alGuardar={(id) => goto(resolve('/amfe/[id]', { id: String(id) }), { replace: true })}
    alCancelar={() => nuevo.cerrar()}
  />
{:else if escala}
  <Cargando promesa={escala}>
    {#snippet children(e)}<EscalaAmfe escala={e.escala} puede={e.puede} alGuardar={() => version++} />{/snippet}
  </Cargando>
{:else}
  <Cargando promesa={lista}>
    {#snippet children(l)}
      {#if l.length}
        <div class="tabla-ancha">
          <table>
            <thead>
              <tr><th>De qué</th><th>Fallos</th><th>El peor</th><th>Cómo está</th><th>Toca revisarlo</th></tr>
            </thead>
            <tbody>
              {#each l as x (x.id)}
                <tr>
                  <td>
                    <a href={resolve('/amfe/[id]', { id: String(x.id) })}>{x.titulo}</a>
                    <span class="sub">
                      {x.activo_codigo ? `${x.activo_codigo} · ${x.activo}` : (x.clase ?? 'Forma de trabajar')}
                    </span>
                  </td>
                  <td>
                    {x.fallos}
                    {#if x.por_decidir}<span class="chapa alerta">{x.por_decidir} por decidir</span>{/if}
                  </td>
                  <td>{x.peor ?? '—'}</td>
                  <td><span class="chapa {ESTADOS[x.estado].tono}">{ESTADOS[x.estado].nombre}</span></td>
                  <td class:tarde={x.revisar !== null && x.revisar < hoy && x.estado !== 'retirado'}>
                    {x.revisar ? fecha(x.revisar) : '—'}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="muted">
          Todavía no hay ninguno. Aquí se piensa, pieza a pieza, cómo podría fallar una máquina y qué pasaría, para
          empezar por lo peor antes de que ocurra. Se conoce como AMFE.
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
  .tarde {
    color: var(--danger);
  }
</style>
