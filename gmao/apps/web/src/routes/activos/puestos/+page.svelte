<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import FormPuesto from '#lib/features/activos/FormPuesto.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha } from '#lib/ui/formato.ts';

  /** Los puestos de máquina de la organización y qué máquina hay en cada uno. */
  const sesion = leerSesion();
  const edita = sesion.puede('activos.editar');
  const datos = api('GET', '/api/posiciones');
  let nuevo = $state(false);
  let buscar = $state('');
</script>

<div class="cabecera">
  <h1>Puestos de máquina</h1>
  <div class="herramientas">
    <input type="search" placeholder="Buscar" aria-label="Buscar puesto o máquina" bind:value={buscar} />
    {#if edita && !nuevo}
      <button class="btn primario" type="button" onclick={() => (nuevo = true)}>
        <Icono nombre="plus" tamano={15} />Nuevo puesto
      </button>
    {/if}
  </div>
</div>
<p class="muted">
  El sitio que una máquina ocupa en la producción. Si se cambia la máquina, el puesto sigue, con su historia y sus
  planes.
</p>
{#if nuevo}
  <FormPuesto
    alGuardar={(id) => goto(resolve('/activos/puestos/[id]', { id: String(id) }))}
    alCancelar={() => (nuevo = false)}
  />
{/if}
<Cargando promesa={datos}>
  {#snippet children(todos)}
    {@const t = buscar.trim().toLowerCase()}
    {@const lista = todos.filter((p) =>
      `${p.codigo} ${p.nombre} ${p.activo_codigo ?? ''} ${p.activo_nombre ?? ''}`.toLowerCase().includes(t),
    )}
    {#if lista.length}
      <div class="tabla-ancha">
        <table>
          <thead><tr><th>Puesto</th><th>Dónde</th><th>Máquina</th><th>Desde</th></tr></thead>
          <tbody>
            {#each lista as p (p.id)}
              <tr>
                <td>
                  <a href={resolve('/activos/puestos/[id]', { id: String(p.id) })}>{p.codigo} · {p.nombre}</a>
                  {#if !p.activo}<span class="chapa gris">Sin usar</span>{/if}
                  {#if p.por_revisar}<span class="chapa alerta">Planes por revisar: {p.por_revisar}</span>{/if}
                </td>
                <td>{p.ubicacion ?? '—'}</td>
                <td>
                  {#if p.activo_id}
                    <a href={resolve('/activos/[id]', { id: String(p.activo_id) })}>{p.activo_codigo}</a>
                    · {p.activo_nombre}
                  {:else if p.ocupado}Otra que no puedes ver
                  {:else if p.activo}<span class="chapa aviso">Vacío</span>
                  {:else}—{/if}
                </td>
                <td>{p.desde ? fecha(p.desde.slice(0, 10)) : '—'}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <p class="muted">{todos.length ? 'Ninguno con ese nombre.' : 'Todavía no hay ninguno.'}</p>
    {/if}
  {/snippet}
</Cargando>
