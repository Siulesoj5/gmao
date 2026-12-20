<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import FormRepuesto from '#lib/features/almacen/FormRepuesto.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fechaHora, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Ficha de un repuesto: existencias en cada almacén, entradas sin pedido y recuentos de inventario, las máquinas
   * en las que va (lista de repuestos de la máquina) y sus últimos movimientos.
   */
  const sesion = leerSesion();
  const gestiona = sesion.puede('almacen.gestionar');
  const id = $derived(Number(page.params.id));
  let version = $state(0);
  const repuesto = $derived.by(() => {
    void version;
    return api('GET', '/api/almacen/repuestos/{id}', { params: { id } });
  });
  const almacenes = gestiona ? api('GET', '/api/almacen/almacenes') : Promise.resolve([]);
  const maquinasTodas = gestiona ? api('GET', '/api/activos') : Promise.resolve([]);
  let editando = $state(false);

  // Entrada sin pedido o recuento de inventario.
  let tipo = $state<'entrada' | 'ajuste' | null>(null);
  let almacen_id = $state(0);
  let cantidad = $state<number | null>(null);
  let precio = $state<number | null>(null);
  let hueco = $state('');
  let comentario = $state('');
  const formMov = new EstadoForm();

  function abrir(t: 'entrada' | 'ajuste') {
    tipo = t;
    cantidad = null;
    precio = null;
    comentario = '';
  }

  function registrar(e: SubmitEvent) {
    e.preventDefault();
    if (!tipo || cantidad === null) return;
    const t = tipo;
    void formMov.run(async () => {
      await api('POST', '/api/almacen/movimientos', {
        body: {
          tipo: t,
          repuesto_id: id,
          almacen_id,
          cantidad: cantidad ?? 0,
          ...(t === 'entrada' && precio !== null ? { precio } : {}),
          ...(hueco.trim() ? { hueco: hueco.trim() } : {}),
          comentario,
        },
      });
      avisos.ok(t === 'entrada' ? 'Entrada registrada' : 'Recuento guardado');
      tipo = null;
      version++;
    });
  }

  // Máquinas en las que va el repuesto.
  let editandoMaquinas = $state(false);
  let maquinas = $state<{ activo_id: number; cantidad: number }[]>([]);
  let nuevaMaquina = $state(0);
  const formMaq = new EstadoForm();

  function guardarMaquinas() {
    void formMaq.run(async () => {
      await api('PUT', '/api/almacen/repuestos/{id}/maquinas', {
        params: { id },
        body: { maquinas: maquinas.filter((m) => m.cantidad > 0) },
      });
      avisos.ok('Máquinas guardadas');
      editandoMaquinas = false;
      version++;
    });
  }

  const TIPOS_MOV = { entrada: 'Entrada', salida: 'Salida a OT', devolucion: 'Devolución', ajuste: 'Ajuste' } as const;
</script>

<p><a href={resolve('/almacen')}>← Almacén</a></p>
<Cargando promesa={repuesto}>
  {#snippet children(r)}
    <h1>{r.descripcion}</h1>
    <div class="fila">
      <span class="muted">{r.codigo}{r.familia_nombre ? ` · ${r.familia_nombre}` : ''}</span>
      {#if !r.activo}<span class="chapa">De baja</span>{/if}
      {#if r.critico}<span class="chapa aviso">Crítico</span>{/if}
      {#if r.a_pedir}<span class="chapa alerta">Hay que pedir {numero(r.cantidad_sugerida)} {r.unidad}</span>{/if}
    </div>

    {#if editando}
      <FormRepuesto
        repuesto={r}
        alGuardar={() => {
          editando = false;
          version++;
        }}
        alCancelar={() => (editando = false)}
      />
    {/if}

    <div class="cifras">
      <div><span class="grande">{numero(r.existencias)}</span> {r.unidad} en total</div>
      <div><span class="grande">{euros(r.precio)}</span> precio medio</div>
      <div><span class="grande">{euros(r.valor)}</span> valor</div>
      <div><span class="grande">{numero(r.consumo_12_meses)}</span> {r.unidad} usados en 12 meses</div>
    </div>

    <dl class="rejilla datos">
      <div>
        <dt>Fabricante</dt>
        <dd>{r.fabricante || '—'} {r.referencia_fabricante}</dd>
      </div>
      <div>
        <dt>Proveedor habitual</dt>
        <dd>
          {#if r.proveedor_id && sesion.puede('proveedores.ver')}
            <a href={resolve('/proveedores/[id]', { id: String(r.proveedor_id) })}>{r.proveedor}</a>
          {:else}{r.proveedor ?? '—'}{/if}
          {r.referencia_proveedor}
        </dd>
      </div>
      <div>
        <dt>Stock crítico</dt>
        <dd>{r.stock_critico > 0 ? numero(r.stock_critico) : '—'}</dd>
      </div>
      <div>
        <dt>Stock de seguridad (mínimo)</dt>
        <dd>{numero(r.stock_minimo)}</dd>
      </div>
      <div>
        <dt>Stock de seguridad sugerido</dt>
        <dd>{r.stock_seguridad_sugerido === null ? '—' : numero(r.stock_seguridad_sugerido, 1)}</dd>
      </div>
      <div>
        <dt>Punto de pedido</dt>
        <dd>{r.punto_pedido === null ? `— (se usa el mínimo)` : numero(r.punto_pedido)}</dd>
      </div>
      <div>
        <dt>Stock máximo</dt>
        <dd>{r.stock_maximo === null ? '—' : numero(r.stock_maximo)}</dd>
      </div>
      <div>
        <dt>Punto de pedido sugerido</dt>
        <dd>
          {r.punto_pedido_sugerido === null ? '—' : numero(r.punto_pedido_sugerido, 1)}
          {#if r.plazo_entrega_dias !== null}<span class="muted">(plazo {r.plazo_entrega_dias} d)</span>{/if}
        </dd>
      </div>
    </dl>
    {#if r.notas}<p class="muted">{r.notas}</p>{/if}
    <p class="muted nota">
      Punto de pedido sugerido = consumo diario de los últimos 12 meses × plazo de entrega del proveedor + stock mínimo
      (Silver, Pyke y Thomas, 2017, cap. 6). Stock de seguridad sugerido = 1,645 × desviación típica del consumo diario
      × √plazo, para un nivel de servicio del 95 % (misma fuente).
    </p>
    {#if gestiona && !editando}
      <p><button class="btn" type="button" onclick={() => (editando = true)}>Cambiar los datos</button></p>
    {/if}

    <h2>Existencias por almacén</h2>
    <table>
      <thead><tr><th>Almacén</th><th>Hueco</th><th class="num">Cantidad</th></tr></thead>
      <tbody>
        {#each r.por_almacen as a (a.almacen_id)}
          <tr>
            <td>
              {a.almacen}{#if a.almacen_tipo !== 'propio'}
                <span class="muted">({a.almacen_tipo === 'consigna' ? 'consigna' : 'de terceros'})</span>{/if}
            </td><td>{a.hueco || '—'}</td><td class="num">{numero(a.cantidad)} {r.unidad}</td>
          </tr>
        {:else}
          <tr><td colspan="3" class="muted">No hay existencias en ningún almacén.</td></tr>
        {/each}
      </tbody>
    </table>
    {#if gestiona}
      <p class="fila">
        <button class="btn" type="button" onclick={() => abrir('entrada')}>Entrada sin pedido</button>
        <button class="btn" type="button" onclick={() => abrir('ajuste')}>Recuento de inventario</button>
      </p>
      {#if tipo}
        <form class="formulario" onsubmit={registrar}>
          <h3>{tipo === 'entrada' ? 'Entrada sin pedido' : 'Recuento de inventario'}</h3>
          <div class="rejilla">
            <label class="campo">
              <span>Almacén</span>
              <select required bind:value={almacen_id}>
                <option value={0} disabled>Elige un almacén</option>
                {#await almacenes then lista}
                  {#each lista.filter((a) => a.activo) as a (a.id)}<option value={a.id}>{a.nombre}</option>{/each}
                {/await}
              </select>
            </label>
            <label class="campo">
              <span>{tipo === 'entrada' ? 'Cantidad que entra' : 'Cantidad contada'}</span>
              <input type="number" required min={tipo === 'entrada' ? 0.0001 : 0} step="any" bind:value={cantidad} />
            </label>
            {#if tipo === 'entrada'}
              <label class="campo">
                <span>Precio unitario (€)</span>
                <input type="number" min="0" step="0.0001" placeholder={String(r.precio)} bind:value={precio} />
              </label>
            {/if}
            <label class="campo"><span>Hueco (estantería)</span><input maxlength="40" bind:value={hueco} /></label>
          </div>
          <label class="campo"><span>Comentario</span><input maxlength="200" bind:value={comentario} /></label>
          {#if formMov.error}<p class="error" role="alert">{formMov.error}</p>{/if}
          <div class="fila">
            <button class="btn primario" disabled={formMov.ocupado || !almacen_id}>Guardar</button>
            <button class="btn sutil" type="button" onclick={() => (tipo = null)}>Cancelar</button>
          </div>
        </form>
      {/if}
    {/if}

    <h2>Máquinas en las que va</h2>
    {#if editandoMaquinas}
      <table>
        <thead><tr><th>Máquina</th><th class="num">Cantidad montada</th><th></th></tr></thead>
        <tbody>
          {#await maquinasTodas then todas}
            {#each maquinas as m, i (m.activo_id)}
              {@const a = todas.find((x) => x.id === m.activo_id)}
              <tr>
                <td>{a ? `${a.codigo} · ${a.nombre}` : m.activo_id}</td>
                <td class="num">
                  <input type="number" min="0" step="any" aria-label="Cantidad" bind:value={maquinas[i]!.cantidad} />
                </td>
                <td>
                  <button class="btn sutil" type="button" onclick={() => maquinas.splice(i, 1)}>Quitar</button>
                </td>
              </tr>
            {/each}
            <tr>
              <td colspan="3">
                <span class="fila">
                  <select aria-label="Añadir máquina" bind:value={nuevaMaquina}>
                    <option value={0}>Añadir una máquina…</option>
                    {#each todas.filter((x) => !maquinas.some((m) => m.activo_id === x.id)) as a (a.id)}
                      <option value={a.id}>{a.codigo} · {a.nombre}</option>
                    {/each}
                  </select>
                  <button
                    class="btn"
                    type="button"
                    disabled={!nuevaMaquina}
                    onclick={() => {
                      maquinas.push({ activo_id: nuevaMaquina, cantidad: 1 });
                      nuevaMaquina = 0;
                    }}
                  >
                    Añadir
                  </button>
                </span>
              </td>
            </tr>
          {/await}
        </tbody>
      </table>
      {#if formMaq.error}<p class="error" role="alert">{formMaq.error}</p>{/if}
      <p class="fila">
        <button class="btn primario" type="button" disabled={formMaq.ocupado} onclick={guardarMaquinas}>Guardar</button>
        <button class="btn sutil" type="button" onclick={() => (editandoMaquinas = false)}>Cancelar</button>
      </p>
    {:else}
      <table>
        <thead><tr><th>Máquina</th><th class="num">Cantidad montada</th></tr></thead>
        <tbody>
          {#each r.maquinas as m (m.activo_id)}
            <tr>
              <td><a href={resolve('/activos/[id]', { id: String(m.activo_id) })}>{m.codigo}</a> · {m.nombre}</td>
              <td class="num">{numero(m.cantidad)}</td>
            </tr>
          {:else}
            <tr><td colspan="2" class="muted">No está asignado a ninguna máquina.</td></tr>
          {/each}
        </tbody>
      </table>
      {#if gestiona}
        <p>
          <button
            class="btn"
            type="button"
            onclick={() => {
              maquinas = r.maquinas.map((m) => ({ activo_id: m.activo_id, cantidad: m.cantidad }));
              editandoMaquinas = true;
            }}
          >
            Cambiar las máquinas
          </button>
        </p>
      {/if}
    {/if}

    <h2>Últimos movimientos</h2>
    <div class="tabla-ancha">
      <table>
        <thead>
          <tr>
            <th>Cuándo</th><th>Tipo</th><th>Almacén</th><th class="num">Cantidad</th><th class="num">Precio</th>
            <th>Origen</th><th>Quién</th><th>Comentario</th>
          </tr>
        </thead>
        <tbody>
          {#each r.movimientos as m (m.id)}
            <tr>
              <td>{fechaHora(m.creado)}</td>
              <td>{TIPOS_MOV[m.tipo]}</td>
              <td>{m.almacen}</td>
              <td class="num">{numero(m.cantidad)}</td>
              <td class="num">{euros(m.precio)}</td>
              <td>
                {#if m.orden_id}
                  <a href={resolve('/ordenes/[id]', { id: String(m.orden_id) })}>OT {m.orden_id}</a>
                {:else if m.pedido_id}
                  <a href={resolve('/almacen/pedidos/[id]', { id: String(m.pedido_id) })}>Pedido {m.pedido_id}</a>
                {/if}
              </td>
              <td>{m.usuario ?? '—'}</td>
              <td>{m.comentario}</td>
            </tr>
          {:else}
            <tr><td colspan="8" class="muted">Ningún movimiento todavía.</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/snippet}
</Cargando>

<style>
  .nota {
    font-size: 13px;
  }
  td input[type='number'] {
    width: 90px;
  }
</style>
