<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import FormModelo from '#lib/features/modelos/FormModelo.svelte';
  import { type EscritoAMano, escritosAMano } from '#lib/features/modelos/tecnicos.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { numero } from '#lib/ui/formato.ts';
  import Interruptor from '#lib/ui/Interruptor.svelte';
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';
  import { contiene } from '#lib/ui/texto.ts';

  /**
   * Modelos de máquina: lo que comparten las máquinas iguales. Una máquina nueva de un modelo empieza con su
   * fabricante, su clase, sus repuestos y sus planes. Debajo salen los que las máquinas llevan escritos a mano.
   */
  const sesion = leerSesion();
  const edita = sesion.puede('activos.editar');
  const datos = Promise.all([api('GET', '/api/modelos'), api('GET', '/api/activos')]);
  let buscar = $state('');
  let deBaja = $state(false);
  let inicial = $state.raw<EscritoAMano | null>(null);
  const nuevo = new PaginaAlta('modelo');

  function abrir(x: EscritoAMano | null) {
    inicial = x;
    nuevo.abrir();
  }
</script>

{#if nuevo.abierta}
  <FormModelo
    {inicial}
    alGuardar={(id) => goto(resolve('/modelos/[id]', { id: String(id) }), { replace: true })}
    alCancelar={() => nuevo.cerrar()}
  />
{:else}
  <div class="cabecera">
    <h1>Modelos de máquina</h1>
    <div class="herramientas">
      <input type="search" placeholder="Buscar modelo" aria-label="Buscar modelo" bind:value={buscar} />
      <Interruptor bind:marcado={deBaja} texto="Ver de baja" borde />
      {#if edita}
        <button class="btn primario" type="button" onclick={() => abrir(null)}>
          <Icono nombre="plus" tamano={15} />Nuevo modelo
        </button>
      {/if}
    </div>
  </div>

  <Cargando promesa={datos}>
    {#snippet children([modelos, maquinas])}
      {@const lista = modelos.filter(
        (m) => (deBaja || m.activo) && contiene(`${m.fabricante} ${m.nombre} ${m.clase}`, buscar),
      )}
      {@const sueltos = escritosAMano(maquinas).filter((m) => contiene(`${m.fabricante} ${m.nombre}`, buscar))}
      {#if lista.length}
        <div class="tabla-ancha">
          <table>
            <thead>
              <tr>
                <th>Modelo</th><th>Fabricante</th><th>Clase</th><th class="num">Potencia</th><th class="num">
                  Máquinas
                </th>
              </tr>
            </thead>
            <tbody>
              {#each lista as m (m.id)}
                <tr>
                  <td>
                    <a href={resolve('/modelos/[id]', { id: String(m.id) })}>{m.nombre}</a>
                    {#if !m.activo}<span class="chapa gris">De baja</span>{/if}
                  </td>
                  <td>{m.fabricante}</td>
                  <td>{m.clase}</td>
                  <td class="num">{m.potencia_kw === null ? '—' : `${numero(m.potencia_kw, 1)} kW`}</td>
                  <td class="num">{m.maquinas}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="muted">
          {modelos.length
            ? 'Ningún modelo con estos filtros.'
            : 'No hay modelos todavía. Con uno, las máquinas nuevas empiezan con su clase, sus repuestos y sus planes.'}
        </p>
      {/if}

      {#if sueltos.length}
        <h2>Escritos a mano en las máquinas <span class="muted sub">· todavía no están en la tabla</span></h2>
        <div class="tabla-ancha">
          <table>
            <thead><tr><th>Modelo</th><th>Fabricante</th><th class="num">Máquinas</th><th></th></tr></thead>
            <tbody>
              {#each sueltos as m (`${m.fabricante}|${m.nombre}`)}
                <tr>
                  <td>{m.nombre}</td>
                  <td>{m.fabricante}</td>
                  <td class="num">{m.maquinas}</td>
                  <td class="num">
                    {#if edita}
                      <button class="btn sutil" type="button" onclick={() => abrir(m)}>Pasar a la tabla</button>
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    {/snippet}
  </Cargando>
{/if}

<style>
  .sub {
    font-weight: 400;
    font-size: 15px;
  }
</style>
