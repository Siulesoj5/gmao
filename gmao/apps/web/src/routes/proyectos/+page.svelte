<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CabeceraCalidad from '#lib/features/mejora/CabeceraCalidad.svelte';
  import FormProyecto from '#lib/features/mejora/FormProyecto.svelte';
  import Requisitos from '#lib/features/mejora/Requisitos.svelte';
  import { avance, ESTADOS_PROYECTO, FASES, ordenar } from '#lib/features/mejora/proyectos.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';

  /** Los proyectos de mejora: por cuál empezar, por dónde va cada uno y qué se aprendió en los terminados. */
  const sesion = leerSesion();
  const puede = sesion.puede('ordenes.planificar');
  const sugerencia = Number(page.url.searchParams.get('sugerencia')) || undefined;
  const nuevo = new PaginaAlta('proyecto', puede && sugerencia !== undefined);
  const lista = api('GET', '/api/proyectos');
  // La sugerencia de la que sale, para no volver a escribir el problema.
  const origen = sugerencia
    ? api('GET', '/api/sugerencias')
        .then((l) => ({ sugerencia_id: sugerencia, problema: l.find((s) => s.id === sugerencia)?.texto }))
        .catch(() => ({}))
    : Promise.resolve({});
  const hoy = fechaLocal();
</script>

{#if nuevo.abierta}
  {#await origen then de}
    <FormProyecto
      {de}
      alGuardar={(id) => goto(resolve('/proyectos/[id]', { id: String(id) }), { replace: true })}
      alCancelar={() => nuevo.cerrar()}
    />
  {/await}
{:else}
  <CabeceraCalidad actual="proyectos">
    {#snippet herramientas()}
      {#if puede}
        <button class="btn primario" type="button" onclick={() => nuevo.abrir()}>
          <Icono nombre="plus" tamano={15} />Empezar un proyecto
        </button>
      {/if}
    {/snippet}
  </CabeceraCalidad>
  <Cargando promesa={lista}>
    {#snippet children(l)}
      {@const abiertos = ordenar(l.filter((x) => x.estado === 'abierto'))}
      {@const acabados = l.filter((x) => x.estado !== 'abierto')}
      {#if abiertos.length}
        <div class="tabla-ancha">
          <table>
            <thead>
              <tr><th>Proyecto</th><th>Fase</th><th>Cómo va</th><th>Quién</th><th>Para cuándo</th></tr>
            </thead>
            <tbody>
              {#each abiertos as x (x.id)}
                {@const v = avance(x.logro)}
                <tr>
                  <td>
                    <a href={resolve('/proyectos/[id]', { id: String(x.id) })}>{x.titulo}</a>
                    <span class="sub">Prioridad {x.prioridad} de 125</span>
                  </td>
                  <td>{FASES[x.fase].nombre}{x.vuelta > 1 ? `, vuelta ${x.vuelta}` : ''}</td>
                  <td>
                    <span class="chapa {v.tono}">{v.texto}</span>
                    {#if x.partida !== null && x.objetivo !== null}
                      <span class="sub">
                        {numero(x.ultimo ?? x.partida)}
                        {x.unidad}, de {numero(x.partida)} a {numero(x.objetivo)}
                      </span>
                    {/if}
                  </td>
                  <td>{x.responsable ?? '—'}</td>
                  <td class:tarde={x.fecha_limite !== null && x.fecha_limite < hoy}>
                    {x.fecha_limite ? fecha(x.fecha_limite) : '—'}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="muted">
          No hay ninguno en marcha. Un proyecto de mejora sirve para arreglar algo que no se quita con una sola orden:
          se mide cómo está, se decide a cuánto se quiere llegar y se comprueba.
        </p>
      {/if}
      {#if acabados.length}
        <h2>Terminados, y qué se aprendió</h2>
        <ul>
          {#each acabados as x (x.id)}
            <li>
              <a href={resolve('/proyectos/[id]', { id: String(x.id) })}>{x.titulo}</a>
              <span class="chapa {ESTADOS_PROYECTO[x.estado].tono}">{ESTADOS_PROYECTO[x.estado].nombre}</span>
              {#if x.estado === 'cerrado'}<span class="muted">{avance(x.logro).texto}</span>{/if}
              {#if x.aprendido}<div>{x.aprendido}</div>{/if}
            </li>
          {/each}
        </ul>
      {/if}
    {/snippet}
  </Cargando>
  {#if puede}
    <details>
      <summary>Qué se pide en cada fase</summary>
      <Requisitos />
    </details>
  {/if}
{/if}

<style>
  details {
    margin-top: 24px;
  }
  summary {
    cursor: pointer;
  }
  .sub {
    display: block;
    color: var(--muted);
    font-size: 13px;
  }
  .tarde {
    color: var(--danger);
  }
  ul {
    list-style: none;
    padding: 0;
  }
  li {
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
  }
</style>
