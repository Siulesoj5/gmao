<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import NuevaNoConformidad from '#lib/features/calidad/NuevaNoConformidad.svelte';
  import { ESTADOS, GRAVEDADES, ORIGENES, tarde } from '#lib/features/calidad/vista.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import CabeceraCalidad from '#lib/features/mejora/CabeceraCalidad.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';

  /** Lo que no ha salido como debía: qué se hace con ello y cómo se evita que se repita. */
  const sesion = leerSesion();
  const orden = Number(page.url.searchParams.get('orden')) || 0;
  const maquina = Number(page.url.searchParams.get('maquina')) || 0;
  const instrumento = Number(page.url.searchParams.get('instrumento')) || 0;
  const proveedor = Number(page.url.searchParams.get('proveedor')) || 0;
  const requisito = page.url.searchParams.get('requisito') ?? '';
  const nueva = new PaginaAlta(
    'no-conformidad',
    [orden, maquina, instrumento, proveedor].some((x) => x > 0),
  );
  const lista = api('GET', '/api/no-conformidades');
  const hoy = fechaLocal();
  let area = $state(Number(page.url.searchParams.get('area')) || 0);
  let ver = $state<'abierta' | 'cerrada' | 'todas'>('abierta');
</script>

{#if nueva.abierta}
  <NuevaNoConformidad
    {orden}
    {maquina}
    {instrumento}
    {proveedor}
    acordado={requisito}
    alGuardar={(id) => goto(resolve('/no-conformidades/[id]', { id: String(id) }), { replace: true })}
    alCancelar={() => nueva.cerrar()}
  />
{:else}
  <CabeceraCalidad actual="no_conformidades">
    {#snippet herramientas()}
      <select aria-label="Qué se ve" bind:value={ver}>
        <option value="abierta">Abiertas</option>
        <option value="cerrada">Cerradas</option>
        <option value="todas">Todas</option>
      </select>
      {#if sesion.puede('maestros.gestionar')}
        <a class="btn" href={resolve('/no-conformidades/tipos')}>Tipos y datos</a>
      {/if}
      {#if sesion.puede('ordenes.avisar')}
        <button class="btn primario" type="button" onclick={() => nueva.abrir()}>
          <Icono nombre="plus" tamano={15} />Apuntar
        </button>
      {/if}
    {/snippet}
  </CabeceraCalidad>
  <Cargando promesa={lista}>
    {#snippet children(l)}
      {@const abiertas = l.filter((x) => x.estado === 'abierta')}
      {@const visibles = l.filter((x) => (ver === 'todas' || x.estado === ver) && (!area || x.area_id === area))}
      {@const areas = [...new Map(l.flatMap((x) => (x.area_id ? [[x.area_id, x.area] as const] : [])))]}
      <p class="resumen">
        <span><b>{abiertas.length}</b> {abiertas.length === 1 ? 'abierta' : 'abiertas'}</span>
        <span class:alerta={abiertas.some((x) => tarde(x, hoy))}>
          <b>{abiertas.filter((x) => tarde(x, hoy)).length}</b> fuera de plazo
        </span>
        <span><b>{abiertas.filter((x) => !x.gravedad).length}</b> sin valorar</span>
      </p>
      {#if areas.length || area}
        <p>
          <select aria-label="Área" bind:value={area}>
            <option value={0}>Todas las áreas</option>
            {#each areas as [id, nombre] (id)}<option value={id}>{nombre}</option>{/each}
          </select>
        </p>
      {/if}
      {#if visibles.length}
        <div class="tabla-ancha">
          <table>
            <thead>
              <tr><th>Qué</th><th>Gravedad</th><th>Quién la lleva</th><th>Antes del</th><th>De dónde sale</th></tr>
            </thead>
            <tbody>
              {#each visibles as x (x.id)}
                <tr>
                  <td>
                    <a href={resolve('/no-conformidades/[id]', { id: String(x.id) })}>{x.titulo}</a>
                    <span class="sub">
                      N.º {x.referencia}{x.activo_codigo ? ` · ${x.activo_codigo}` : ''} · {fecha(x.detectada)}
                      {#if x.estado !== 'abierta'}· {ESTADOS[x.estado].nombre}{/if}
                    </span>
                  </td>
                  <td>
                    {#if x.gravedad}
                      <span class="chapa {GRAVEDADES[x.gravedad].tono}">{GRAVEDADES[x.gravedad].nombre}</span>
                    {:else}<span class="muted">Sin valorar</span>{/if}
                  </td>
                  <td>{x.responsable ?? '—'}</td>
                  <td class:alerta={tarde(x, hoy)}>{x.fecha_objetivo ? fecha(x.fecha_objetivo) : '—'}</td>
                  <td>
                    {ORIGENES[x.origen]}{#if x.tipo || x.area}<span class="sub">
                        {[x.tipo, x.area].filter(Boolean).join(' · ')}
                      </span>{/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="muted">
          {l.length
            ? 'No hay ninguna de estas.'
            : 'Todavía no hay ninguna. Aquí se apunta lo que no sale como debe: una reparación mal hecha, material defectuoso o una medida fuera de lo pedido.'}
        </p>
      {/if}
    {/snippet}
  </Cargando>
{/if}

<style>
  .sub {
    display: block;
    color: var(--muted);
    font-size: 13px;
  }
  td.alerta {
    color: var(--danger);
  }
</style>
