<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import FormSolicitud from '#lib/features/almacen/FormSolicitud.svelte';
  import { SITUACIONES } from '#lib/features/almacen/solicitudes.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { euros, fecha } from '#lib/ui/formato.ts';
  import { PaginaAlta } from '#lib/ui/pagina-alta.svelte.ts';

  /** Lo que la gente ha pedido que se compre y cómo va. Se puede llegar desde un repuesto o desde una orden. */
  const sesion = leerSesion();
  const pide = sesion.puede('almacen.consumir');
  const repuesto = Number(page.url.searchParams.get('repuesto')) || 0;
  const orden = Number(page.url.searchParams.get('orden')) || null;
  const nueva = new PaginaAlta('solicitud', pide && (repuesto > 0 || orden !== null));
  const lista = api('GET', '/api/almacen/solicitudes');
  const repuestos = pide ? api('GET', '/api/almacen/repuestos') : Promise.resolve([]);
  let ver = $state<'abiertas' | 'todas'>('abiertas');
  const ABIERTAS = ['pendiente', 'aprobada', 'pedida'];
</script>

{#if nueva.abierta}
  <Cargando promesa={repuestos}>
    {#snippet children(r)}
      <FormSolicitud
        repuestos={r}
        {repuesto}
        {orden}
        alGuardar={(id) => goto(resolve('/almacen/solicitudes/[id]', { id: String(id) }), { replace: true })}
        alCancelar={() => nueva.cerrar()}
      />
    {/snippet}
  </Cargando>
{:else}
  <div class="cabecera">
    <h1>Solicitudes de compra</h1>
    <div class="herramientas">
      <select aria-label="Qué se ve" bind:value={ver}>
        <option value="abiertas">Las que están en marcha</option>
        <option value="todas">Todas</option>
      </select>
      {#if pide}
        <button class="btn primario" type="button" onclick={() => nueva.abrir()}>
          <Icono nombre="plus" tamano={15} />Pedir que se compre algo
        </button>
      {/if}
    </div>
  </div>
  <Cargando promesa={lista}>
    {#snippet children(l)}
      {@const visibles = l.filter((s) => ver === 'todas' || ABIERTAS.includes(s.situacion))}
      {#if visibles.length}
        <div class="tabla-ancha">
          <table>
            <thead>
              <tr>
                <th>Solicitud</th><th>Cómo va</th><th>Para qué</th><th>Quién</th><th>Para cuándo</th>
                <th class="num">Importe</th>
              </tr>
            </thead>
            <tbody>
              {#each visibles as s (s.id)}
                <tr>
                  <td>
                    <a href={resolve('/almacen/solicitudes/[id]', { id: String(s.id) })}>
                      {s.resumen}
                    </a>{s.lineas_total > 2 ? ` y ${s.lineas_total - 2} más` : ''}
                  </td>
                  <td>
                    <span class="chapa {SITUACIONES[s.situacion].tono}">{SITUACIONES[s.situacion].nombre}</span>
                    {#if s.situacion === 'aprobada' && s.ofertas_pedidas}
                      <span class="sub">Han contestado {s.ofertas_recibidas} de {s.ofertas_pedidas} proveedores</span>
                    {/if}
                  </td>
                  <td>{s.motivo}</td>
                  <td>{s.creado_por ?? ''}</td>
                  <td>{fecha(s.para_cuando)}</td>
                  <td class="num">{euros(s.importe)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="muted">
          {l.length ? 'No hay ninguna en marcha.' : 'Todavía nadie ha pedido nada.'}
        </p>
      {/if}
    {/snippet}
  </Cargando>
{/if}
