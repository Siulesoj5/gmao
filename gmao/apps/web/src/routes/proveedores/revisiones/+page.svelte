<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { DECISIONES, ESTADOS_REVISION } from '#lib/features/proveedores/externalizacion.ts';
  import FormRevision from '#lib/features/proveedores/FormRevision.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha } from '#lib/ui/formato.ts';
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';

  /** Si compensa seguir encargando fuera: los proveedores que toca mirar y las revisiones hechas. */
  const sesion = leerSesion();
  const propone = sesion.puede('ordenes.planificar');
  const nueva = new PaginaAlta('revisión');
  let elegido = $state(0);
  const carga = api('GET', '/api/externalizacion');
  function mirar(id: number) {
    elegido = id;
    nueva.abrir();
  }
</script>

{#if nueva.abierta}
  <FormRevision
    proveedor={elegido}
    alGuardar={(id) => goto(resolve('/proveedores/revisiones/[id]', { id: String(id) }), { replace: true })}
    alCancelar={() => nueva.cerrar()}
  />
{:else}
  <p><a href={resolve('/proveedores')}>← Servicios externos</a></p>
  <div class="cabecera">
    <h1>Si compensa encargar fuera</h1>
    {#if propone}
      <div class="herramientas">
        <button class="btn primario" type="button" onclick={() => mirar(0)}>
          <Icono nombre="plus" tamano={15} />Mirar un proveedor
        </button>
      </div>
    {/if}
  </div>
  <Cargando promesa={carga}>
    {#snippet children(d: Respuesta<'/api/externalizacion'>)}
      {#if d.sin_revisar.length}
        <h2>Toca mirarlos</h2>
        <ul class="tocan">
          {#each d.sin_revisar as p (p.id)}
            <li>
              <span>
                <a href={resolve('/proveedores/[id]', { id: String(p.id) })}>{p.nombre}</a>
                <span class="sub">
                  {p.trabajos === 1 ? 'Un trabajo' : `${p.trabajos} trabajos`} en el último año. {p.proxima
                    ? `Tocaba el ${fecha(p.proxima)}`
                    : 'No se ha mirado nunca'}
                </span>
              </span>
              {#if propone}<button class="btn" type="button" onclick={() => mirar(p.id)}>Mirarlo</button>{/if}
            </li>
          {/each}
        </ul>
      {/if}
      {#if d.revisiones.length}
        <h2>Ya mirados</h2>
        <div class="tabla-ancha">
          <table>
            <thead><tr><th>Proveedor</th><th>Qué se propone</th><th>Estado</th><th>Volver a mirarlo</th></tr></thead>
            <tbody>
              {#each d.revisiones as x (x.id)}
                <tr>
                  <td>
                    <a href={resolve('/proveedores/revisiones/[id]', { id: String(x.id) })}>{x.proveedor}</a>
                    <span class="sub">
                      {x.contrato ? `${x.contrato}. ` : ''}Del {fecha(x.desde)} al {fecha(x.hasta)}
                    </span>
                  </td>
                  <td>{DECISIONES[x.decision]}</td>
                  <td>
                    <span class="chapa {ESTADOS_REVISION[x.estado].tono}">{ESTADOS_REVISION[x.estado].nombre}</span>
                  </td>
                  <td>{x.proxima ? fecha(x.proxima) : ''}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else if !d.sin_revisar.length}<p class="muted">Todavía no hay trabajos de proveedores que mirar.</p>{/if}
    {/snippet}
  </Cargando>
{/if}

<style>
  .tocan {
    display: grid;
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .tocan li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding-bottom: 8px;
    border-bottom: 1px solid var(--border);
  }
</style>
