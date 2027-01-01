<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import FormInventario from '#lib/features/almacen/FormInventario.svelte';
  import PorPartes from '#lib/features/almacen/PorPartes.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaHora } from '#lib/ui/formato.ts';
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';

  /** Contar lo que hay en un almacén y ajustar lo que no coincide. */
  const sesion = leerSesion();
  const lista = api('GET', '/api/almacen/recuentos');
  const inventarios = api('GET', '/api/almacen/inventarios');
  let preparando = $state(false);
  const almacenes = api('GET', '/api/almacen/almacenes').then((l) =>
    l.filter((a) => a.activo).sort((a, b) => b.articulos - a.articulos),
  );
  const nuevo = new PaginaAlta('recuento');
  const form = new EstadoForm();
  let nombre = $state('');
  let almacen_id = $state(0);
  void almacenes.then(
    (l) => (almacen_id ||= l[0]?.id ?? 0),
    () => undefined,
  );
  function empezar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const { id } = await api('POST', '/api/almacen/recuentos', { body: { nombre: nombre.trim(), almacen_id } });
      await goto(resolve('/almacen/recuentos/[id]', { id: String(id) }), { replace: true });
    });
  }
</script>

{#if nuevo.abierta}
  <PaginaFormulario
    icono="repuestos"
    seccion="Recuentos"
    titulo="Nuevo recuento"
    accion="Empezar"
    ocupado={form.ocupado}
    error={form.error}
    onsubmit={empezar}
    alCancelar={() => nuevo.cerrar()}
  >
    {#snippet cabeza()}
      <input
        class="nombre-ficha"
        required
        maxlength="100"
        placeholder="Nombre, por ejemplo «Fin de año»"
        aria-label="Nombre"
        bind:value={nombre}
      />
    {/snippet}
    <label class="campo">
      <span><Icono nombre="warehouse" tamano={16} />Almacén</span>
      <select required bind:value={almacen_id}>
        {#await almacenes then l}{#each l as a (a.id)}<option value={a.id}>
              {a.nombre} ({a.articulos}
              {a.articulos === 1 ? 'repuesto' : 'repuestos'})
            </option>{/each}{/await}
      </select>
    </label>
    <p class="muted">Se puede seguir sacando material mientras se cuenta. Las existencias no cambian hasta cerrarlo.</p>
  </PaginaFormulario>
{:else}
  <div class="cabecera">
    <h1>Recuentos del almacén</h1>
    {#if sesion.puede('almacen.gestionar')}
      <div class="herramientas">
        <button class="btn primario" type="button" onclick={() => nuevo.abrir()}>
          <Icono nombre="plus" tamano={15} />Nuevo recuento
        </button>
      </div>
    {/if}
  </div>
  <PorPartes />
  <section>
    <h2>Inventarios</h2>
    <p class="muted">Para contar el almacén en varios días, como a fin de año, y guardar lo que había.</p>
    <Cargando promesa={inventarios}>
      {#snippet children(l)}
        {#if l.length}
          <div class="tabla-ancha">
            <table>
              <thead>
                <tr>
                  <th>Inventario</th><th>Estado</th><th>Se cuenta</th><th>Es del día</th><th class="num">
                    Días hechos
                  </th>
                </tr>
              </thead>
              <tbody>
                {#each l as x (x.id)}
                  <tr>
                    <td><a href={resolve('/almacen/inventarios/[id]', { id: String(x.id) })}>{x.nombre}</a></td>
                    <td>
                      <span class="chapa {x.estado === 'abierto' ? 'aviso' : 'bien'}">
                        {x.estado === 'abierto' ? 'Abierto' : 'Cerrado'}
                      </span>
                    </td>
                    <td>{fecha(x.desde)} a {fecha(x.hasta)}</td>
                    <td>{fecha(x.corte)}</td>
                    <td class="num">{x.jornadas_hechas} de {x.jornadas_total}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {/if}
      {/snippet}
    </Cargando>
    {#if preparando}
      <FormInventario
        alGuardar={(id) => void goto(resolve('/almacen/inventarios/[id]', { id: String(id) }))}
        alCancelar={() => (preparando = false)}
      />
    {:else if sesion.puede('almacen.gestionar')}
      <button class="btn" type="button" onclick={() => (preparando = true)}>Preparar un inventario</button>
    {/if}
  </section>
  <h2>Recuentos</h2>
  <Cargando promesa={lista}>
    {#snippet children(l)}
      {#if l.length}
        <div class="tabla-ancha">
          <table>
            <thead>
              <tr>
                <th>Recuento</th><th>Almacén</th><th>Estado</th><th class="num">Contados</th><th class="num">
                  No coinciden
                </th><th>Empezado</th>
              </tr>
            </thead>
            <tbody>
              {#each l as r (r.id)}
                <tr>
                  <td><a href={resolve('/almacen/recuentos/[id]', { id: String(r.id) })}>{r.nombre}</a></td>
                  <td>{r.almacen}{r.zona ? `, zona ${r.zona}` : ''}</td>
                  <td>
                    <span class="chapa {r.estado === 'abierto' ? 'aviso' : 'bien'}">
                      {r.estado === 'abierto' ? 'Abierto' : 'Cerrado'}
                    </span>
                  </td>
                  <td class="num">{r.contadas} de {r.total}</td>
                  <td class="num">{r.diferencias}</td>
                  <td>{fechaHora(r.creado)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="muted">Todavía no hay ninguno. Sirven para comprobar que lo que hay es lo que dice el programa.</p>
      {/if}
    {/snippet}
  </Cargando>
{/if}

<style>
  section {
    margin: 8px 0 28px;
  }
</style>
