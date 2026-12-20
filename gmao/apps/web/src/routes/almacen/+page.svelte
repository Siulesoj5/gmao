<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import FormRepuesto from '#lib/features/almacen/FormRepuesto.svelte';
  import NuevoPedido from '#lib/features/almacen/NuevoPedido.svelte';
  import { ESTADOS_PEDIDO, tonoPedido } from '#lib/features/proveedores/etiquetas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { euros, fecha, fechaHora, numero } from '#lib/ui/formato.ts';

  /**
   * Almacén de repuestos: los artículos con sus existencias (y los que hay que pedir), los pedidos a proveedores y
   * los últimos movimientos. Las salidas a las órdenes se hacen desde cada orden de trabajo.
   */
  const sesion = leerSesion();
  const gestiona = sesion.puede('almacen.gestionar');
  let pestana = $state<'repuestos' | 'pedidos' | 'movimientos'>('repuestos');
  let version = $state(0);
  const repuestos = $derived.by(() => {
    void version;
    return api('GET', '/api/almacen/repuestos');
  });
  const pedidos = $derived.by(() => {
    void version;
    return pestana === 'pedidos' ? api('GET', '/api/almacen/pedidos') : Promise.resolve([]);
  });
  const movimientos = $derived(
    pestana === 'movimientos' ? api('GET', '/api/almacen/movimientos') : Promise.resolve([]),
  );
  let alta = $state(false);
  let nuevoPedido = $state<{
    proveedor: number;
    lineas: { repuesto_id: number; cantidad: number; precio: null }[];
  } | null>(null);
  let buscar = $state('');
  let clase = $state('');
  const CLASES = {
    repuesto: 'Repuesto',
    consumible: 'Consumible',
    herramienta: 'Herramienta',
    instrumento: 'Instrumento',
  };
  let soloAPedir = $state(false);
  let familia = $state('');

  const TIPOS_MOV = { entrada: 'Entrada', salida: 'Salida a OT', devolucion: 'Devolución', ajuste: 'Ajuste' } as const;
</script>

<div class="fila cabeza">
  <h1>Almacén</h1>
  {#if gestiona}
    <span class="fila">
      <button class="btn" type="button" onclick={() => (nuevoPedido = { proveedor: 0, lineas: [] })}>
        Nuevo pedido
      </button>
      <button class="btn primario" type="button" onclick={() => (alta = !alta)}>Nuevo repuesto</button>
    </span>
  {/if}
</div>

{#if alta}
  <FormRepuesto
    alGuardar={(id) => goto(resolve('/almacen/[id]', { id: String(id) }))}
    alCancelar={() => (alta = false)}
  />
{/if}

<div class="pestanas" role="group" aria-label="Vista">
  <button type="button" aria-pressed={pestana === 'repuestos'} onclick={() => (pestana = 'repuestos')}>
    Repuestos
  </button>
  <button type="button" aria-pressed={pestana === 'pedidos'} onclick={() => (pestana = 'pedidos')}>Pedidos</button>
  <button type="button" aria-pressed={pestana === 'movimientos'} onclick={() => (pestana = 'movimientos')}>
    Movimientos
  </button>
</div>

<Cargando promesa={repuestos}>
  {#snippet children(lista)}
    {@const aPedir = lista.filter((r) => r.activo && r.a_pedir)}
    {#if nuevoPedido}
      <NuevoPedido
        repuestos={lista}
        proveedorInicial={nuevoPedido.proveedor}
        lineasIniciales={nuevoPedido.lineas}
        alCrear={(id) => goto(resolve('/almacen/pedidos/[id]', { id: String(id) }))}
        alCancelar={() => (nuevoPedido = null)}
      />
    {/if}
    {#if pestana === 'repuestos'}
      {@const familias = [...new Set(lista.map((r) => r.familia_nombre).filter((f): f is string => !!f))].sort()}
      {@const q = buscar.trim().toLowerCase()}
      {@const visibles = lista.filter(
        (r) =>
          (!soloAPedir || r.a_pedir) &&
          (!familia || r.familia_nombre === familia) &&
          (!clase || r.clase === clase) &&
          `${r.codigo} ${r.descripcion} ${r.referencia_fabricante} ${r.fabricante}`.toLowerCase().includes(q),
      )}
      <div class="cifras">
        <div><span class="grande">{lista.filter((r) => r.activo).length}</span> repuestos</div>
        <div><span class="grande">{euros(lista.reduce((s, r) => s + r.valor, 0))}</span> en el almacén</div>
        <div class:alerta={aPedir.length > 0}><span class="grande">{aPedir.length}</span> hay que pedir</div>
        <div class:alerta={aPedir.some((r) => r.critico)}>
          <span class="grande">{aPedir.filter((r) => r.critico).length}</span> críticos por pedir
        </div>
        <div class:alerta={lista.some((r) => r.activo && r.nivel === 'critico')}>
          <span class="grande">{lista.filter((r) => r.activo && r.nivel === 'critico').length}</span> bajo el stock crítico
        </div>
      </div>
      {#if gestiona && aPedir.length}
        <p class="fila">
          <span class="muted">Pedir lo que falta a su proveedor habitual:</span>
          {#each [...new Set(aPedir.map((r) => r.proveedor_id))] as pid (pid)}
            {@const deEste = aPedir.filter((r) => r.proveedor_id === pid)}
            <button
              class="btn"
              type="button"
              onclick={() =>
                (nuevoPedido = {
                  proveedor: pid ?? 0,
                  lineas: deEste.map((r) => ({ repuesto_id: r.id, cantidad: r.cantidad_sugerida, precio: null })),
                })}
            >
              {deEste[0]?.proveedor ?? 'Sin proveedor'} ({deEste.length})
            </button>
          {/each}
        </p>
      {/if}
      <div class="fila filtros">
        <input type="search" placeholder="Buscar por código, descripción o referencia" bind:value={buscar} />
        <select aria-label="Familia" bind:value={familia}>
          <option value="">Todas las familias</option>
          {#each familias as f (f)}<option value={f}>{f}</option>{/each}
        </select>
        <select aria-label="Clase" bind:value={clase}>
          <option value="">Repuestos, consumibles, herramientas e instrumentos</option>
          {#each Object.entries(CLASES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
        </select>
        <label class="fila"><input type="checkbox" bind:checked={soloAPedir} /> Solo los que hay que pedir</label>
      </div>
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr>
              <th>Código</th><th>Descripción</th><th>Familia</th><th class="num">Existencias</th>
              <th class="num">Punto de pedido</th><th class="num">Precio medio</th><th class="num">Valor</th><th></th>
            </tr>
          </thead>
          <tbody>
            {#each visibles as r (r.id)}
              <tr class:inactiva={!r.activo}>
                <td><a href={resolve('/almacen/[id]', { id: String(r.id) })}>{r.codigo}</a></td>
                <td>
                  {r.descripcion}{#if r.critico}<span class="muted"> · crítico</span>{/if}
                  {#if r.clase !== 'repuesto'}<span class="muted"> · {CLASES[r.clase].toLowerCase()}</span>{/if}
                </td>
                <td>{r.familia_nombre ?? '—'}</td>
                <td class="num">
                  {numero(r.existencias)}
                  {r.unidad}
                  {#if r.reservado > 0}<br /><span class="muted reservado">{numero(r.reservado)} reservado</span>{/if}
                </td>
                <td class="num">{numero(r.punto_efectivo)}</td>
                <td class="num">{euros(r.precio)}</td>
                <td class="num">{euros(r.valor)}</td>
                <td>
                  {#if r.nivel === 'critico'}<span class="chapa alerta">Bajo el stock crítico</span>
                  {:else if r.nivel === 'seguridad'}<span class="chapa alerta">Bajo el de seguridad</span>{/if}
                  {#if r.a_pedir}<span class="chapa alerta">Pedir {numero(r.cantidad_sugerida)}</span>{/if}
                </td>
              </tr>
            {:else}
              <tr>
                <td colspan="8" class="muted">
                  No hay repuestos{buscar || soloAPedir || familia ? ' que coincidan' : ' todavía'}.
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <p class="muted nota">
        Se pide al llegar al punto de pedido (o al stock mínimo si no lo tiene), hasta el stock máximo. El precio medio
        es el ponderado de las entradas.
      </p>
    {/if}
  {/snippet}
</Cargando>

{#if pestana === 'pedidos'}
  <Cargando promesa={pedidos}>
    {#snippet children(lista)}
      <table>
        <thead>
          <tr>
            <th>N.º</th><th>Proveedor</th><th>Referencia</th><th>Estado</th><th>Pedido</th><th>Previsto</th>
            <th>Recibido</th><th class="num">Importe</th>
          </tr>
        </thead>
        <tbody>
          {#each lista as x (x.id)}
            <tr>
              <td><a href={resolve('/almacen/pedidos/[id]', { id: String(x.id) })}>{x.id}</a></td>
              <td>{x.proveedor}</td>
              <td>{x.referencia || '—'}</td>
              <td><span class="chapa {tonoPedido(x.estado)}">{ESTADOS_PEDIDO[x.estado]}</span></td>
              <td>{fecha(x.fecha_pedido)}</td>
              <td>{fecha(x.fecha_prevista)}</td>
              <td>{fecha(x.fecha_recepcion)}</td>
              <td class="num">{euros(x.importe)}</td>
            </tr>
          {:else}
            <tr><td colspan="8" class="muted">Ningún pedido todavía.</td></tr>
          {/each}
        </tbody>
      </table>
    {/snippet}
  </Cargando>
{:else if pestana === 'movimientos'}
  <Cargando promesa={movimientos}>
    {#snippet children(lista)}
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr>
              <th>Cuándo</th><th>Tipo</th><th>Repuesto</th><th>Almacén</th><th class="num">Cantidad</th>
              <th class="num">Precio</th><th>Orden</th><th>Quién</th>
            </tr>
          </thead>
          <tbody>
            {#each lista as m (m.id)}
              <tr>
                <td>{fechaHora(m.creado)}</td>
                <td>{TIPOS_MOV[m.tipo]}</td>
                <td><a href={resolve('/almacen/[id]', { id: String(m.repuesto_id) })}>{m.repuesto_codigo}</a></td>
                <td>{m.almacen}</td>
                <td class="num">{numero(m.cantidad)} {m.unidad}</td>
                <td class="num">{euros(m.precio)}</td>
                <td>
                  {#if m.orden_id}<a href={resolve('/ordenes/[id]', { id: String(m.orden_id) })}>
                      OT {m.orden_id}
                    </a>{/if}
                </td>
                <td>{m.usuario ?? '—'}</td>
              </tr>
            {:else}
              <tr><td colspan="8" class="muted">Ningún movimiento todavía.</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
    {/snippet}
  </Cargando>
{/if}

<style>
  .reservado {
    font-size: 12px;
  }
  .filtros {
    gap: 8px 24px;
    margin-bottom: 8px;
  }
  input[type='search'] {
    width: min(340px, 100%);
  }
  .nota {
    font-size: 13px;
  }
</style>
