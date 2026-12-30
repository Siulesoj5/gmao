<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import SelectorUbicacion from '#lib/features/maestros/SelectorUbicacion.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';

  /** Comprobar qué máquinas hay de verdad y dónde están. */
  const sesion = leerSesion();
  const lista = api('GET', '/api/inventarios');
  const nuevo = new PaginaAlta('inventario');
  const form = new EstadoForm();
  let nombre = $state('');
  let ubicacion_id = $state(0);
  let clase_id = $state(0);
  let clases = $state.raw<{ id: number; nombre: string }[]>([]);
  void api('GET', '/api/taxonomia').then(
    (t) => (clases = t.clases),
    () => undefined,
  );
  function empezar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const { id } = await api('POST', '/api/inventarios', {
        body: { nombre: nombre.trim(), ubicacion_id: ubicacion_id || null, clase_id: clase_id || null },
      });
      await goto(resolve('/inventarios/[id]', { id: String(id) }), { replace: true });
    });
  }
</script>

{#if nuevo.abierta}
  <PaginaFormulario
    icono="activos"
    seccion="Inventarios"
    titulo="Nuevo inventario"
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
        placeholder="Nombre, por ejemplo «Taller, enero»"
        aria-label="Nombre"
        bind:value={nombre}
      />
    {/snippet}
    <SelectorUbicacion bind:valor={ubicacion_id} etiqueta="Dónde se mira" vacio="En todas partes" fijo />
    <label class="campo">
      <span><Icono nombre="activos" tamano={16} />Qué máquinas</span>
      <select bind:value={clase_id}>
        <option value={0}>De todas las clases</option>
        {#each clases as c (c.id)}<option value={c.id}>{c.nombre}</option>{/each}
      </select>
    </label>
    <p class="muted">Al empezar se guarda qué máquinas en uso debería haber y dónde.</p>
  </PaginaFormulario>
{:else}
  <div class="cabecera">
    <h1>Inventarios de máquinas</h1>
    {#if sesion.puede('activos.editar')}
      <div class="herramientas">
        <button class="btn primario" type="button" onclick={() => nuevo.abrir()}>
          <Icono nombre="plus" tamano={15} />Nuevo inventario
        </button>
      </div>
    {/if}
  </div>
  <Cargando promesa={lista}>
    {#snippet children(l)}
      {#if l.length}
        <div class="tabla-ancha">
          <table>
            <thead>
              <tr>
                <th>Inventario</th><th>Qué se mira</th><th>Estado</th><th class="num">Miradas</th><th class="num">
                  Por resolver
                </th><th>Empezado</th>
              </tr>
            </thead>
            <tbody>
              {#each l as i (i.id)}
                {@const total = i.recuento.previstas + i.recuento.no_previstas}
                <tr>
                  <td><a href={resolve('/inventarios/[id]', { id: String(i.id) })}>{i.nombre}</a></td>
                  <td>{i.alcance}</td>
                  <td>
                    <span class="chapa {i.estado === 'abierto' ? 'aviso' : 'bien'}">
                      {i.estado === 'abierto' ? 'Abierto' : 'Cerrado'}
                    </span>
                  </td>
                  <td class="num">{total - i.recuento.pendientes} de {total}</td>
                  <td class="num">{i.recuento.por_resolver}</td>
                  <td>{fechaHora(i.creado)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="muted">Todavía no hay ninguno. Sirven para comprobar qué máquinas hay de verdad y dónde están.</p>
      {/if}
    {/snippet}
  </Cargando>
{/if}
