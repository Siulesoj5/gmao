<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import { delAnio, ESTADOS_AUDITORIA, RIESGOS, sinEmpezar } from '#lib/features/calidad/auditorias.ts';
  import FormAuditoria from '#lib/features/calidad/FormAuditoria.svelte';
  import ListasAuditoria from '#lib/features/calidad/ListasAuditoria.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CabeceraCalidad from '#lib/features/mejora/CabeceraCalidad.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';

  /** El programa de auditorías del año y las listas de preguntas. */
  const sesion = leerSesion();
  const puede = sesion.puede('ordenes.planificar');
  const nueva = new PaginaAlta('auditoria');
  const lista = api('GET', '/api/auditorias-calidad');
  const hoy = fechaLocal();
  let anio = $state(hoy.slice(0, 4));
  const enListas = $derived(page.url.searchParams.get('listas') === '1');
</script>

{#if nueva.abierta}
  <FormAuditoria
    alGuardar={(id) => goto(resolve('/auditorias/[id]', { id: String(id) }), { replace: true })}
    alCancelar={() => nueva.cerrar()}
  />
{:else}
  <CabeceraCalidad actual="auditorias">
    {#snippet herramientas()}
      {#if enListas}
        <a class="btn" href={resolve('/auditorias')}>Volver al programa</a>
      {:else}
        <a class="btn" href="{resolve('/auditorias')}?listas=1">Listas de preguntas</a>
        {#if puede}
          <button class="btn primario" type="button" onclick={() => nueva.abrir()}>
            <Icono nombre="plus" tamano={15} />Preparar
          </button>
        {/if}
      {/if}
    {/snippet}
  </CabeceraCalidad>
  {#if enListas}
    <ListasAuditoria {puede} />
  {:else}
    <Cargando promesa={lista}>
      {#snippet children(l)}
        {@const anios = [...new Set([hoy.slice(0, 4), ...l.map((x) => x.fecha.slice(0, 4))])].sort()}
        {@const visibles = delAnio(l, anio, hoy)}
        {@const tardes = visibles.filter((x) => sinEmpezar(x, hoy)).length}
        {@const pendientes = visibles.reduce((s, x) => s + x.pendientes, 0)}
        <p class="resumen">
          <label class="anio">
            Año
            <select bind:value={anio}>
              {#each anios as a (a)}<option value={a}>{a}</option>{/each}
            </select>
          </label>
          <span><b>{visibles.filter((x) => x.estado === 'planificada').length}</b> por hacer</span>
          <span class:alerta={tardes > 0}><b>{tardes}</b> con la fecha pasada</span>
          <span><b>{pendientes}</b> {pendientes === 1 ? 'cosa' : 'cosas'} sin resolver</span>
        </p>
        {#if visibles.length}
          <div class="tabla-ancha">
            <table>
              <thead>
                <tr><th>Auditoría</th><th>Fecha</th><th>Cómo va</th><th>Quién la dirige</th><th>Qué salió</th></tr>
              </thead>
              <tbody>
                {#each visibles as x (x.id)}
                  <tr>
                    <td>
                      <a href={resolve('/auditorias/[id]', { id: String(x.id) })}>{x.titulo}</a>
                      <span class="sub">
                        N.º {x.referencia} · Riesgo {RIESGOS[x.riesgo].toLowerCase()}{x.proveedor || x.entidad
                          ? ` · ${x.proveedor ?? x.entidad}`
                          : ''}{x.repite_meses ? ` · cada ${x.repite_meses} meses` : ''}
                      </span>
                    </td>
                    <td class:tarde={sinEmpezar(x, hoy)}>{fecha(x.fecha)}</td>
                    <td>
                      <span class="chapa {ESTADOS_AUDITORIA[x.estado].tono}">{ESTADOS_AUDITORIA[x.estado].nombre}</span>
                    </td>
                    <td>{x.auditor ?? '—'}</td>
                    <td>
                      {#if x.no_conformidades || x.otros}
                        {x.no_conformidades}
                        {x.no_conformidades === 1 ? 'no conformidad' : 'no conformidades'}{x.otros
                          ? ` y ${x.otros} ${x.otros === 1 ? 'observación' : 'observaciones'}`
                          : ''}
                        {#if x.pendientes}<span class="sub">{x.pendientes} sin resolver</span>{/if}
                      {:else}—{/if}
                    </td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {:else}
          <p class="muted">
            No hay ninguna en {anio}. Una auditoría es pararse a mirar si una parte del trabajo se hace como se dijo que
            se haría.
          </p>
        {/if}
      {/snippet}
    </Cargando>
  {/if}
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
  .anio {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
</style>
