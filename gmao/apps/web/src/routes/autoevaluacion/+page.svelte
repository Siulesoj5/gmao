<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import FormAutoevaluacion from '#lib/features/autoevaluacion/FormAutoevaluacion.svelte';
  import Modelos from '#lib/features/autoevaluacion/Modelos.svelte';
  import Reconocimientos from '#lib/features/autoevaluacion/Reconocimientos.svelte';
  import { ESTADOS } from '#lib/features/autoevaluacion/vista.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CabeceraCalidad from '#lib/features/mejora/CabeceraCalidad.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';

  /** Cómo de bien trabaja la organización, dicho por ella misma y por los de fuera. */
  const puede = leerSesion().puede('ordenes.planificar');
  const nueva = new PaginaAlta('autoevaluacion');
  const ver = $derived(page.url.searchParams.get('ver'));
  let version = $state(0);
  const lista = $derived((void version, ver ? null : api('GET', '/api/autoevaluaciones')));
  const modelos = $derived((void version, ver === 'modelos' ? api('GET', '/api/autoevaluaciones/modelos') : null));
  const fuera = $derived((void version, ver === 'fuera' ? api('GET', '/api/autoevaluaciones/reconocimientos') : null));
  const hoy = fechaLocal();
</script>

<CabeceraCalidad actual="autoevaluacion">
  {#snippet herramientas()}
    {#if ver}<a class="btn" href={resolve('/autoevaluacion')}>Volver</a>
    {:else if !nueva.abierta}
      <a class="btn" href="{resolve('/autoevaluacion')}?ver=fuera">Certificados y premios</a>
      <a class="btn" href="{resolve('/autoevaluacion')}?ver=modelos">Modelos</a>
      {#if puede}
        <button class="btn primario" type="button" onclick={() => nueva.abrir()}>
          <Icono nombre="plus" tamano={15} />Empezar una
        </button>
      {/if}
    {/if}
  {/snippet}
</CabeceraCalidad>
{#if nueva.abierta}
  <FormAutoevaluacion
    alGuardar={(id) => goto(resolve('/autoevaluacion/[id]', { id: String(id) }), { replace: true })}
    alCancelar={() => nueva.cerrar()}
  />
{:else if modelos}
  <Cargando promesa={modelos}>
    {#snippet children(d)}<Modelos datos={d} alGuardar={() => version++} />{/snippet}
  </Cargando>
{:else if fuera}
  <Cargando promesa={fuera}>
    {#snippet children(l)}<Reconocimientos lista={l} {puede} alCambiar={() => version++} />{/snippet}
  </Cargando>
{:else if lista}
  <Cargando promesa={lista}>
    {#snippet children(l)}
      {#if l.length}
        <div class="tabla-ancha">
          <table>
            <thead><tr><th>Título</th><th>Cómo está</th><th>Puntos</th><th>Para cuándo</th></tr></thead>
            <tbody>
              {#each l as x (x.id)}
                <tr>
                  <td>
                    <a href={resolve('/autoevaluacion/[id]', { id: String(x.id) })}>{x.titulo}</a>
                    <span class="sub">{x.modelo}{x.responsable ? `. La lleva ${x.responsable}` : ''}</span>
                  </td>
                  <td>
                    <span class="chapa {ESTADOS[x.estado].tono}">{ESTADOS[x.estado].nombre}</span>
                    {#if x.estado !== 'cerrada'}
                      <span class="sub">
                        {x.estado === 'abierta' ? 'Llevas' : 'Acordados'}
                        {x.hechos} de {x.criterios} criterios
                      </span>
                    {/if}
                  </td>
                  <td>{x.puntos === null ? '—' : `${x.puntos.toLocaleString('es')} de ${x.maximo}`}</td>
                  <td class:tarde={x.estado !== 'cerrada' && x.fecha_limite !== null && x.fecha_limite < hoy}>
                    {x.cerrada ? `Terminada el ${fecha(x.cerrada)}` : x.fecha_limite ? fecha(x.fecha_limite) : '—'}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="muted">
          Todavía no hay ninguna. Cada uno puntúa por su lado cómo se trabaja, luego se acuerda una nota entre todos y
          se encarga lo que haya que mejorar. Repetirla cada año dice si se avanza.
        </p>
      {/if}
    {/snippet}
  </Cargando>
{/if}

<style>
  td:nth-child(n + 3) {
    white-space: nowrap;
  }
  .sub {
    display: block;
    color: var(--muted);
    font-size: 13px;
  }
  .tarde {
    color: var(--danger);
  }
</style>
