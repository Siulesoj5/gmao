<script lang="ts">
  import { cantidadDe } from '#lib/ui/valores-campo.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import { ESTADOS_PEDIDO, tonoPedido } from '#lib/features/proveedores/etiquetas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fecha, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';

  /**
   * Un pedido a proveedor: sus líneas, enviarlo o cancelarlo y recibirlo (todo o en parte). Lo recibido entra en el
   * almacén elegido y recalcula el precio medio ponderado de cada repuesto.
   */
  const sesion = leerSesion();
  const gestiona = sesion.puede('almacen.gestionar');
  const id = $derived(Number(page.params.id));
  let version = $state(0);
  const pedido = $derived.by(() => {
    void version;
    return api('GET', '/api/almacen/pedidos/{id}', { params: { id } });
  });
  const almacenes = gestiona ? api('GET', '/api/almacen/almacenes') : Promise.resolve([]);
  const accion = new EstadoForm();

  let recibiendo = $state(false);
  let almacen_id = $state(0);
  let incidencia = $state('');
  let cantidades = $state<Record<number, number | null>>({});
  const formRecepcion = new EstadoForm();

  function hacer(que: 'enviar' | 'cancelar') {
    if (que === 'cancelar' && !confirmarCancelar) {
      confirmarCancelar = true;
      return;
    }
    void accion.run(async () => {
      await api('POST', '/api/almacen/pedidos/{id}/acciones', { params: { id }, body: { accion: que } });
      avisos.ok(que === 'enviar' ? 'Pedido enviado' : 'Pedido cancelado');
      confirmarCancelar = false;
      version++;
    });
  }
  let confirmarCancelar = $state(false);

  function abrirRecepcion(lineas: { id: number; cantidad: number; recibida: number }[]) {
    cantidades = Object.fromEntries(lineas.map((l) => [l.id, Math.max(0, l.cantidad - l.recibida)]));
    incidencia = '';
    recibiendo = true;
  }

  function recibir(e: SubmitEvent) {
    e.preventDefault();
    void formRecepcion.run(async () => {
      const lineas = Object.entries(cantidades)
        .map(([linea, c]) => ({ linea_id: Number(linea), cantidad: c ?? 0 }))
        .filter((l) => l.cantidad > 0);
      const r = await api('POST', '/api/almacen/pedidos/{id}/recepcion', {
        params: { id },
        body: { almacen_id, lineas, ...(incidencia.trim() ? { incidencia: incidencia.trim() } : {}) },
      });
      avisos.ok(r.estado === 'recibido' ? 'Pedido recibido completo' : 'Recepción parcial registrada');
      recibiendo = false;
      version++;
    });
  }
</script>

<p><a href={resolve('/almacen')}>← Almacén</a></p>
<Cargando promesa={pedido}>
  {#snippet children(p)}
    <h1>Pedido {p.id}</h1>
    <div class="fila">
      <span class="chapa {tonoPedido(p.estado)}">{ESTADOS_PEDIDO[p.estado]}</span>
      {#if sesion.puede('proveedores.ver')}
        <a href={resolve('/proveedores/[id]', { id: String(p.proveedor_id) })}>{p.proveedor}</a>
      {:else}<span>{p.proveedor}</span>{/if}
      {#if p.referencia}<span class="muted">Ref. {p.referencia}</span>{/if}
    </div>

    <dl class="rejilla datos">
      <div>
        <dt>Creado</dt>
        <dd>
          {fecha(p.creado)}{#if p.creado_por}
            · <span {...conFicha(p.creado_por_id, p.creado_por)}>{p.creado_por}</span>{/if}
        </dd>
      </div>
      <div>
        <dt>Pedido</dt>
        <dd>{fecha(p.fecha_pedido)}</dd>
      </div>
      <div>
        <dt>Previsto</dt>
        <dd>{fecha(p.fecha_prevista)}</dd>
      </div>
      <div>
        <dt>Recibido</dt>
        <dd>{fecha(p.fecha_recepcion)}</dd>
      </div>
      <div>
        <dt>Importe</dt>
        <dd>{euros(p.importe)}</dd>
      </div>
    </dl>
    {#if p.notas}<p class="muted">{p.notas}</p>{/if}
    {#if p.incidencia}<p><span class="chapa alerta">Incidencia</span> {p.incidencia}</p>{/if}

    <table>
      <thead>
        <tr>
          <th>Repuesto</th><th class="num">Pedido</th><th class="num">Recibido</th><th class="num">Precio</th>
          <th class="num">Importe</th>{#if recibiendo}<th class="num">Llega ahora</th>{/if}
        </tr>
      </thead>
      <tbody>
        {#each p.lineas as l (l.id)}
          <tr>
            <td>
              <a href={resolve('/almacen/[id]', { id: String(l.repuesto_id) })}>{l.repuesto_codigo}</a> · {l.repuesto}
            </td>
            <td class="num">{numero(l.cantidad)} {l.unidad}</td>
            <td class="num" class:incompleta={l.recibida < l.cantidad && p.estado !== 'borrador'}>
              {numero(l.recibida)}
            </td>
            <td class="num">{euros(l.precio)}</td>
            <td class="num">{euros(l.cantidad * l.precio)}</td>
            {#if recibiendo}
              <td class="num">
                <input
                  type="number"
                  {...cantidadDe(l.unidad, true)}
                  max="1000000"
                  aria-label="Cantidad que llega de {l.repuesto_codigo}"
                  bind:value={cantidades[l.id]}
                />
              </td>
            {/if}
          </tr>
        {/each}
      </tbody>
    </table>

    {#if gestiona}
      {#if accion.error}<p class="error" role="alert">{accion.error}</p>{/if}
      {#if recibiendo}
        <form class="formulario" onsubmit={recibir}>
          <div class="rejilla">
            <label class="campo">
              <span><Icono nombre="warehouse" tamano={16} />Almacén donde entra</span>
              <select required bind:value={almacen_id}>
                <option value={0} disabled>Elige un almacén</option>
                {#await almacenes then lista}
                  {#each lista.filter((a) => a.activo) as a (a.id)}<option value={a.id}>{a.nombre}</option>{/each}
                {/await}
              </select>
            </label>
          </div>
          <label class="campo">
            <span><Icono nombre="circle-alert" tamano={16} />Incidencia</span>
            <input placeholder="Añadir" maxlength="300" bind:value={incidencia} /><small class="muted">
              Material dañado, equivocado, falta albarán…
            </small>
          </label>
          {#if formRecepcion.error}<p class="error" role="alert">{formRecepcion.error}</p>{/if}
          <div class="fila">
            <button class="btn primario" disabled={formRecepcion.ocupado || !almacen_id}>Registrar la recepción</button>
            <button class="btn sutil" type="button" onclick={() => (recibiendo = false)}>Cancelar</button>
          </div>
        </form>
      {:else}
        <p class="fila">
          {#if p.estado === 'borrador'}
            <button class="btn primario" type="button" disabled={accion.ocupado} onclick={() => hacer('enviar')}>
              Marcar como enviado al proveedor
            </button>
          {/if}
          {#if p.estado === 'pedido' || p.estado === 'parcial'}
            <button class="btn primario" type="button" onclick={() => abrirRecepcion(p.lineas)}>
              Recibir material
            </button>
          {/if}
          {#if p.estado === 'borrador' || p.estado === 'pedido'}
            <button class="btn sutil" type="button" disabled={accion.ocupado} onclick={() => hacer('cancelar')}>
              {confirmarCancelar ? 'Pulsa otra vez para cancelar el pedido' : 'Cancelar el pedido'}
            </button>
          {/if}
        </p>
      {/if}
    {/if}
  {/snippet}
</Cargando>

<style>
  .incompleta {
    color: var(--warn);
  }
  td input[type='number'] {
    width: 90px;
  }
</style>
