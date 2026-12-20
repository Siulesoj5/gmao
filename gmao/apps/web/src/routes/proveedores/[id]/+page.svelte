<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import { ESTADOS_PEDIDO, tonoPedido, TIPOS_PROVEEDOR } from '#lib/features/proveedores/etiquetas.ts';
  import FormProveedor from '#lib/features/proveedores/FormProveedor.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { euros, fecha, numero } from '#lib/ui/formato.ts';

  /**
   * Ficha de un proveedor con sus estadísticas: lo que se le ha comprado, el plazo real frente al pactado, cuántos
   * pedidos llegan a tiempo y con incidencias, y sus trabajos en las órdenes (coste, parada y reincidencias).
   */
  const sesion = leerSesion();
  const id = $derived(Number(page.params.id));
  let version = $state(0);
  const proveedor = $derived.by(() => {
    void version;
    return api('GET', '/api/proveedores/{id}', { params: { id } });
  });
  const pedidos = $derived(
    sesion.puede('almacen.ver') ? api('GET', '/api/almacen/pedidos', { query: { proveedor_id: id } }) : null,
  );
  let editando = $state(false);
  const pct = (v: number | null) => (v === null ? '—' : `${numero(v, 1)} %`);
</script>

<p><a href={resolve('/proveedores')}>← Proveedores</a></p>
<Cargando promesa={proveedor}>
  {#snippet children(p)}
    {@const e = p.estadisticas}
    <h1>{p.nombre}</h1>
    <div class="fila">
      <span class="muted">{p.codigo} · {TIPOS_PROVEEDOR[p.tipo]}</span>
      {#if !p.activo}<span class="chapa">De baja</span>{/if}
      {#if p.homologado}<span class="chapa bien">Homologado</span>{:else}<span class="chapa alerta">
          No homologado
        </span>{/if}
    </div>
    {#if editando}
      <FormProveedor
        proveedor={p}
        alGuardar={() => {
          editando = false;
          version++;
        }}
        alCancelar={() => (editando = false)}
      />
    {/if}

    <dl class="rejilla datos">
      <div>
        <dt>NIF</dt>
        <dd>{p.nif || '—'}</dd>
      </div>
      <div>
        <dt>Contacto</dt>
        <dd>{p.contacto || '—'}</dd>
      </div>
      <div>
        <dt>Teléfono</dt>
        <dd>{p.telefono || '—'}</dd>
      </div>
      <div>
        <dt>Email</dt>
        <dd>
          {#if p.email}<a href="mailto:{p.email}">{p.email}</a>{:else}—{/if}
        </dd>
      </div>
      <div>
        <dt>Web</dt>
        <dd>
          {#if p.web}
            <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- es una dirección de fuera del programa -->
            <a href={p.web} target="_blank" rel="noopener noreferrer">{p.web}</a>
          {:else}—{/if}
        </dd>
      </div>
      <div>
        <dt>Dirección</dt>
        <dd>{p.direccion || '—'}</dd>
      </div>
    </dl>
    {#if p.notas}<p class="muted">{p.notas}</p>{/if}
    {#if sesion.puede('catalogos.gestionar') && !editando}
      <p><button class="btn" type="button" onclick={() => (editando = true)}>Cambiar los datos</button></p>
    {/if}

    <h2>Compras</h2>
    <div class="cifras">
      <div><span class="grande">{e.pedidos}</span> pedidos</div>
      <div><span class="grande">{euros(e.importe)}</span> comprado</div>
      <div>
        <span class="grande">{e.plazo_medio_dias === null ? '—' : `${numero(e.plazo_medio_dias, 1)} d`}</span>
        plazo real{p.plazo_entrega_dias !== null ? ` (pactado ${p.plazo_entrega_dias} d)` : ''}
      </div>
      <div class:alerta={e.a_tiempo_pct !== null && e.a_tiempo_pct < 80}>
        <span class="grande">{pct(e.a_tiempo_pct)}</span> a tiempo
      </div>
      <div class:alerta={(e.incidencias_pct ?? 0) > 10}>
        <span class="grande">{pct(e.incidencias_pct)}</span> con incidencias
      </div>
      <div><span class="grande">{euros(e.consumo_repuestos_12_meses)}</span> de sus repuestos usados en 12 meses</div>
    </div>

    <h2>Trabajos en órdenes</h2>
    <div class="cifras">
      <div><span class="grande">{e.intervenciones_terminadas}</span> trabajos terminados</div>
      <div><span class="grande">{euros(e.coste_intervenciones)}</span> facturado</div>
      <div><span class="grande">{numero(e.horas_parada_intervenciones, 1)} h</span> de parada</div>
      <div class:alerta={e.reincidencias_30_dias > 0}>
        <span class="grande">{e.reincidencias_30_dias}</span> reincidencias en 30 días
      </div>
    </div>
    <p class="muted nota">
      Reincidencia: el mismo elemento de la misma máquina vuelve a averiarse en los 30 días siguientes a su trabajo.
      Plazo real y entregas a tiempo salen de los pedidos recibidos. Sirven para evaluar al proveedor (ISO 9001:2015,
      apartado 8.4).
    </p>
  {/snippet}
</Cargando>

{#if pedidos}
  <h2>Pedidos</h2>
  <Cargando promesa={pedidos}>
    {#snippet children(lista)}
      <table>
        <thead>
          <tr>
            <th>N.º</th><th>Referencia</th><th>Estado</th><th>Pedido</th><th>Previsto</th><th>Recibido</th><th
              class="num"
            >
              Importe
            </th>
          </tr>
        </thead>
        <tbody>
          {#each lista as x (x.id)}
            <tr>
              <td><a href={resolve('/almacen/pedidos/[id]', { id: String(x.id) })}>{x.id}</a></td>
              <td>{x.referencia || '—'}</td>
              <td><span class="chapa {tonoPedido(x.estado)}">{ESTADOS_PEDIDO[x.estado]}</span></td>
              <td>{fecha(x.fecha_pedido)}</td>
              <td>{fecha(x.fecha_prevista)}</td>
              <td>{fecha(x.fecha_recepcion)}</td>
              <td class="num">{euros(x.importe)}</td>
            </tr>
          {:else}
            <tr><td colspan="7" class="muted">Ningún pedido todavía.</td></tr>
          {/each}
        </tbody>
      </table>
    {/snippet}
  </Cargando>
{/if}

<style>
  .nota {
    font-size: 13px;
  }
</style>
