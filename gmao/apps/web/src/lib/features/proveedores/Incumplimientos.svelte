<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha } from '#lib/ui/formato.ts';

  /** Lo que el proveedor no ha cumplido en el último año. Sale solo de las órdenes y los pedidos. */
  let { proveedor, contrato }: { proveedor: number; contrato?: number } = $props();
  const sesion = leerSesion();
  type Falta = Respuesta<'/api/proveedores/{id}/incumplimientos'>['lista'][number];
  const datos = $derived(
    api('GET', '/api/proveedores/{id}/incumplimientos', {
      params: { id: proveedor },
      query: { cobertura_id: contrato },
    }),
  );
  let todas = $state(false);
  const apuntar = (x: Falta) => {
    const q = new URLSearchParams({ proveedor: String(proveedor) });
    if (x.orden_id) q.set('orden', String(x.orden_id));
    if (x.acordado) q.set('requisito', x.acordado.slice(0, 1000));
    return q.toString();
  };
</script>

<section>
  <h2 class="doc-seccion">Lo que no ha cumplido <span class="n">en 12 meses</span></h2>
  <Cargando promesa={datos}>
    {#snippet children(d)}
      {@const plazo = d.lista.filter((x) => x.clase === 'plazo').length}
      {#if d.lista.length}
        <p class="muted">
          {plazo} de plazo y {d.lista.length - plazo} de trabajo o material mal hecho.
        </p>
        <ul>
          {#each todas ? d.lista : d.lista.slice(0, 8) as x, i (i)}
            <li>
              <div>
                <span class="chapa {x.clase === 'plazo' ? 'aviso' : 'alerta'}">
                  {x.clase === 'plazo' ? 'Plazo' : 'Mal hecho'}
                </span>
                {x.que}
                <div class="muted">
                  {fecha(x.fecha)} ·
                  {#if x.orden_id}
                    <a href={resolve('/ordenes/[id]', { id: String(x.orden_id) })}>{x.de}</a>
                  {:else}<a href={resolve('/almacen/pedidos/[id]', { id: String(x.pedido_id) })}>{x.de}</a>{/if}
                  {x.acordado ? `. Lo acordado: ${x.acordado}` : ''}
                </div>
              </div>
              {#if x.no_conformidad_id}
                <a href={resolve('/no-conformidades/[id]', { id: String(x.no_conformidad_id) })}>
                  {x.no_conformidad}{x.no_conformidad_abierta ? '' : ', cerrada'}
                </a>
              {:else if sesion.puede('ordenes.avisar')}
                <a class="btn sutil" href="{resolve('/no-conformidades')}?{apuntar(x)}">Apuntar no conformidad</a>
              {/if}
            </li>
          {/each}
        </ul>
        {#if d.lista.length > 8 && !todas}
          <button class="btn sutil" type="button" onclick={() => (todas = true)}>Ver las {d.lista.length}</button>
        {/if}
      {:else if d.trabajos || d.pedidos}<p class="muted">Ha cumplido todo lo que se puede comprobar.</p>
      {:else}<p class="muted">Todavía no hay trabajos ni pedidos con los que comprobarlo.</p>{/if}
    {/snippet}
  </Cargando>
</section>

<style>
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 12px;
    align-items: center;
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  li > div {
    flex: 1 1 260px;
    overflow-wrap: anywhere;
  }
</style>
