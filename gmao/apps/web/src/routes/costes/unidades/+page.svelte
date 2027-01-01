<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import FormUnidad from '#lib/features/costes/FormUnidad.svelte';
  import UnidadesDeHoja from '#lib/features/costes/UnidadesDeHoja.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { euros } from '#lib/ui/formato.ts';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';

  /** Lo que cuesta cada metro, cada pieza o cada vez de los trabajos que se repiten. */
  type Lista = Respuesta<'/api/costes/unidades'>;
  const sesion = leerSesion();
  const gestiona = sesion.puede('costes.gestionar');
  const nueva = new PaginaAlta('unidad');
  let carga = $state.raw(api('GET', '/api/costes/unidades'));
  let buscar = $state('');
  let deBaja = $state(false);
  let trayendo = $state(false);
  const visibles = (l: Lista) => {
    const t = buscar.trim().toLowerCase();
    return l.filter(
      (x) => (deBaja || x.activo) && (!t || `${x.codigo} ${x.nombre} ${x.alcance}`.toLowerCase().includes(t)),
    );
  };
</script>

{#if nueva.abierta}
  <FormUnidad
    alGuardar={(id) => goto(resolve('/costes/unidades/[id]', { id: String(id) }), { replace: true })}
    alCancelar={() => nueva.cerrar()}
  />
{:else}
  <div class="cabecera">
    <h1>Unidades de obra</h1>
    <div class="herramientas">
      <input type="search" placeholder="Buscar" aria-label="Buscar unidad de obra" bind:value={buscar} />
      <Interruptor bind:marcado={deBaja} texto="Ver de baja" borde />
      {#if gestiona}
        <button class="btn" type="button" onclick={() => (trayendo = !trayendo)}>Traer de una hoja</button>
        <button class="btn primario" type="button" onclick={() => nueva.abrir()}>
          <Icono nombre="plus" tamano={15} />Nueva
        </button>
      {/if}
    </div>
  </div>
  <p class="muted">Lo que cuesta un metro, una pieza o una vez de los trabajos que se repiten.</p>
  {#if trayendo}
    <UnidadesDeHoja
      alGuardar={() => {
        trayendo = false;
        carga = api('GET', '/api/costes/unidades');
      }}
      alCancelar={() => (trayendo = false)}
    />
  {/if}
  <Cargando promesa={carga}>
    {#snippet children(l: Lista)}
      {@const lista = visibles(l)}
      {#if lista.length}
        <div class="tabla-ancha">
          <table>
            <thead><tr><th>Trabajo</th><th>Precio</th><th>Estado</th></tr></thead>
            <tbody>
              {#each lista as x (x.id)}
                <tr>
                  <td>
                    <a href={resolve('/costes/unidades/[id]', { id: String(x.id) })}>{x.nombre}</a>
                    <span class="sub">{x.codigo}</span>
                  </td>
                  <td>{x.precio === null ? '' : `${euros(x.precio)} por ${x.unidad}`}</td>
                  <td>
                    {#if !x.activo}<span class="chapa gris">De baja</span>{/if}
                    {#if x.borrador}
                      <span class="chapa aviso">{x.version ? 'Cambio sin aprobar' : 'Sin aprobar'}</span>
                    {:else if x.activo}<span class="chapa bien">En vigor</span>{/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="muted">{l.length ? 'Ninguna con esa búsqueda.' : 'Todavía no hay ninguna.'}</p>
      {/if}
    {/snippet}
  </Cargando>
{/if}
