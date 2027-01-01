<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import FormTrabajo from '#lib/features/costes/FormTrabajo.svelte';
  import { ESTADOS_TRABAJO } from '#lib/features/costes/trabajos.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { euros, fecha } from '#lib/ui/formato.ts';
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';

  /** Lo que se calcula que costará cada trabajo, tenga ya orden o no. */
  type Lista = Respuesta<'/api/costes/trabajos'>;
  const sesion = leerSesion();
  const gestiona = sesion.puede('costes.gestionar');
  const orden = Number(page.url.searchParams.get('orden')) || 0;
  const nuevo = new PaginaAlta('presupuesto', gestiona && orden > 0);
  const carga = api('GET', '/api/costes/trabajos');
  let buscar = $state('');
  let estado = $state('');
  const visibles = (l: Lista) => {
    const t = buscar.trim().toLowerCase();
    return l.filter(
      (x) =>
        (estado === 'cancelado' ? x.cancelado : !x.cancelado && (!estado || x.estado === estado)) &&
        (!t || `${x.nombre} ${x.activo_codigo ?? ''} ${x.orden_id ?? ''}`.toLowerCase().includes(t)),
    );
  };
</script>

{#if nuevo.abierta}
  <FormTrabajo
    {orden}
    alGuardar={(id) => goto(resolve('/costes/trabajos/[id]', { id: String(id) }), { replace: true })}
    alCancelar={() => nuevo.cerrar()}
  />
{:else}
  <div class="cabecera">
    <h1>Presupuestos de trabajos</h1>
    <div class="herramientas">
      <input type="search" placeholder="Buscar" aria-label="Buscar presupuesto" bind:value={buscar} />
      <select aria-label="Estado" bind:value={estado}>
        <option value="">Todos</option>
        {#each Object.entries(ESTADOS_TRABAJO).filter(([k]) => k !== 'sustituido') as [k, e] (k)}
          <option value={k}>{e.nombre}</option>
        {/each}
        <option value="cancelado">Cancelado</option>
      </select>
      {#if gestiona}
        <button class="btn primario" type="button" onclick={() => nuevo.abrir()}>
          <Icono nombre="plus" tamano={15} />Nuevo
        </button>
      {/if}
    </div>
  </div>
  <Cargando promesa={carga}>
    {#snippet children(l: Lista)}
      {@const lista = visibles(l)}
      {#if lista.length}
        <div class="tabla-ancha">
          <table>
            <thead><tr><th>Trabajo</th><th>Estado</th><th>Aprobado</th><th>Hecho el</th></tr></thead>
            <tbody>
              {#each lista as x (x.id)}
                <tr>
                  <td>
                    <a href={resolve('/costes/trabajos/[id]', { id: String(x.id) })}>{x.nombre}</a>
                    <span class="sub">
                      {[x.activo_codigo, x.orden_id ? `Orden ${x.orden_id}` : ''].filter(Boolean).join(' · ')}
                    </span>
                  </td>
                  <td>
                    {#if x.cancelado}<span class="chapa gris">Cancelado</span>
                    {:else}
                      <span class="chapa {ESTADOS_TRABAJO[x.estado].tono}">{ESTADOS_TRABAJO[x.estado].nombre}</span>
                    {/if}
                  </td>
                  <td>{x.aprobado === null ? '' : euros(x.aprobado)}</td>
                  <td>{fecha(x.creado)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}<p class="muted">{l.length ? 'Ninguno con ese filtro.' : 'Todavía no hay ninguno.'}</p>{/if}
    {/snippet}
  </Cargando>
{/if}
