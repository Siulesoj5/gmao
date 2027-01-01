<script lang="ts">
  import NoEsSuSitio from '#lib/features/almacen/NoEsSuSitio.svelte';
  import ElegirLote from '#lib/features/almacen/ElegirLote.svelte';
  import LotesQueEntran from '#lib/features/almacen/LotesQueEntran.svelte';
  import { enEnvases } from '#lib/features/almacen/compra.ts';
  import { type LoteQueEntra, loteVacio, paraEnviar } from '#lib/features/almacen/lotes.ts';
  import { cantidadDe } from '#lib/ui/valores-campo.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { type Respuesta, api } from '#lib/api/client.ts';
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
  let sitio_motivo = $state('');
  let incidencia = $state('');
  let cantidades = $state<Record<number, number | null>>({});
  let revisar = $state<Record<number, boolean>>({});
  let devolviendo = $state(0);
  let devolucion = $state({ cantidad: null as number | null, almacen_id: 0, motivo: '', reponer: false });
  const formDevolucion = new EstadoForm();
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

  function abrirRecepcion(lineas: { id: number; cantidad: number; recibida: number; revisar: 0 | 1 }[]) {
    revisar = Object.fromEntries(lineas.map((l) => [l.id, l.revisar === 1]));
    cantidades = Object.fromEntries(lineas.map((l) => [l.id, Math.max(0, l.cantidad - l.recibida)]));
    entran = Object.fromEntries(lineas.map((l) => [l.id, [loteVacio()]]));
    incidencia = '';
    sitio_motivo = '';
    recibiendo = true;
  }

  /** Lo que se queda por revisar dice su lote al aceptarlo, no ahora. */
  const lotesDe = (p: Respuesta<'/api/almacen/pedidos/{id}'>, linea: number) => {
    const l = p.lineas.find((x) => x.id === linea)!;
    return revisar[linea] ? {} : paraEnviar(l.control, $state.snapshot(entran[linea] ?? []));
  };
  let entran = $state<Record<number, LoteQueEntra[]>>({});
  let lote_id = $state<number | null>(null);
  function recibir(e: SubmitEvent, p: Respuesta<'/api/almacen/pedidos/{id}'>) {
    e.preventDefault();
    void formRecepcion.run(async () => {
      const lineas = Object.entries(cantidades)
        .map(([linea, c]) => ({
          linea_id: Number(linea),
          cantidad: c ?? 0,
          revisar: revisar[Number(linea)] ?? false,
          ...lotesDe(p, Number(linea)),
        }))
        .filter((l) => l.cantidad > 0);
      const r = await api('POST', '/api/almacen/pedidos/{id}/recepcion', {
        params: { id },
        body: { almacen_id, lineas, sitio_motivo, ...(incidencia.trim() ? { incidencia: incidencia.trim() } : {}) },
      });
      avisos.ok(
        r.por_revisar
          ? 'Recibido. Lo que hay que revisar no se puede usar todavía'
          : r.estado === 'recibido'
            ? 'Pedido recibido completo'
            : 'Recepción parcial registrada',
      );
      recibiendo = false;
      version++;
    });
  }

  const devolubles = (l: { recibida: number; devuelta: number; en_revision: number }) =>
    Math.max(0, l.recibida - l.devuelta - l.en_revision);
  function devolver(e: SubmitEvent) {
    e.preventDefault();
    void formDevolucion.run(async () => {
      await api('POST', '/api/almacen/pedidos/{id}/devolucion', {
        params: { id },
        body: { ...$state.snapshot(devolucion), linea_id: devolviendo, cantidad: devolucion.cantidad ?? 0, lote_id },
      });
      avisos.ok('Devolución apuntada');
      devolviendo = 0;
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

    <div class="tabla-ancha">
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
                {#if l.solicitud_id}
                  · <a href={resolve('/almacen/solicitudes/[id]', { id: String(l.solicitud_id) })}>
                    Solicitud {l.solicitud_id}
                  </a>
                {/if}
              </td>
              <td class="num">
                {numero(l.cantidad)}
                {l.unidad}{#if l.envase}<div class="muted">{enEnvases(l.cantidad, l.envase, l.por_envase)}</div>{/if}
              </td>
              <td class="num" class:incompleta={l.recibida < l.cantidad && p.estado !== 'borrador'}>
                {numero(l.recibida)}
                {#if l.en_revision}
                  <div><a href={resolve('/almacen/revisiones')}>{numero(l.en_revision)} por revisar</a></div>
                {/if}
                {#if l.devuelta}<div class="muted">{numero(l.devuelta)} no se han quedado</div>{/if}
              </td>
              <td class="num">
                {euros(l.precio)}{#if l.envase && l.por_envase}<div class="muted">
                    {euros(l.precio * l.por_envase)} cada {l.envase}
                  </div>{/if}
              </td>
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
                  {#if l.envase && l.por_envase}
                    {@const trae = l.por_envase}
                    <label class="mirar">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        max="1000000"
                        value={Math.round(((cantidades[l.id] ?? 0) / trae) * 100) / 100}
                        aria-label="Llegan de {l.repuesto_codigo}, contado por {l.envase}"
                        onchange={(e) =>
                          (cantidades[l.id] = Math.round((Number(e.currentTarget.value) || 0) * trae * 1000) / 1000)}
                      />{l.envase}
                    </label>
                    <div class="muted">{enEnvases(cantidades[l.id] ?? 0, l.envase, trae)}</div>
                  {/if}
                  <label class="mirar">
                    <input type="checkbox" disabled={l.revisar === 1} bind:checked={revisar[l.id]} />Revisar
                  </label>
                </td>
              {/if}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>

    {#if gestiona}
      {#if accion.error}<p class="error" role="alert">{accion.error}</p>{/if}
      {#if recibiendo}
        <form class="formulario" onsubmit={(e) => recibir(e, p)}>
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
              Material dañado, equivocado, falta albarán… Si llega más de lo pedido, qué se hace con ello.
            </small>
          </label>
          {#each p.lineas as l (l.id)}
            {#if l.control !== 'no' && (cantidades[l.id] ?? 0) > 0 && !revisar[l.id] && entran[l.id]}
              <LotesQueEntran
                control={l.control}
                cantidad={cantidades[l.id] ?? 0}
                nombre={l.repuesto_codigo}
                bind:lotes={entran[l.id]!}
              />
            {/if}
          {/each}
          <NoEsSuSitio
            {almacen_id}
            entran={p.lineas.map((l) => ({ repuesto_id: l.repuesto_id, cantidad: cantidades[l.id] ?? 0 }))}
            bind:motivo={sitio_motivo}
          />
          {#if formRecepcion.error}<p class="error" role="alert">{formRecepcion.error}</p>{/if}
          <div class="fila">
            <button class="btn primario" disabled={formRecepcion.ocupado || !almacen_id}>Registrar la recepción</button>
            <button class="btn sutil" type="button" onclick={() => (recibiendo = false)}>Cancelar</button>
          </div>
        </form>
      {:else if devolviendo}
        {@const devuelve = p.lineas.find((l) => l.id === devolviendo)}
        <form class="formulario" onsubmit={devolver}>
          <h2>Devolver al proveedor</h2>
          <div class="rejilla">
            <label class="campo">
              <span><Icono nombre="package" tamano={16} />Qué se devuelve</span>
              <select bind:value={devolviendo}>
                {#each p.lineas.filter((l) => devolubles(l) > 0) as l (l.id)}
                  <option value={l.id}>{l.repuesto_codigo} · {l.repuesto}</option>
                {/each}
              </select>
            </label>
            <label class="campo">
              <span><Icono nombre="boxes" tamano={16} />Cuánto</span>
              <input
                type="number"
                required
                {...cantidadDe(p.lineas.find((l) => l.id === devolviendo)?.unidad)}
                max={devolubles(
                  p.lineas.find((l) => l.id === devolviendo) ?? { recibida: 0, devuelta: 0, en_revision: 0 },
                )}
                bind:value={devolucion.cantidad}
              />
            </label>
            <label class="campo">
              <span><Icono nombre="warehouse" tamano={16} />De qué almacén sale</span>
              <select required bind:value={devolucion.almacen_id}>
                <option value={0} disabled>Elige un almacén</option>
                {#await almacenes then lista}
                  {#each lista as a (a.id)}<option value={a.id}>{a.nombre}</option>{/each}
                {/await}
              </select>
            </label>
            {#if devuelve && devuelve.control !== 'no' && devolucion.almacen_id}
              <ElegirLote repuestoId={devuelve.repuesto_id} almacenId={devolucion.almacen_id} bind:lote_id />
            {/if}
          </div>
          <label class="campo">
            <span><Icono nombre="circle-alert" tamano={16} />Por qué</span>
            <input required maxlength="200" bind:value={devolucion.motivo} />
          </label>
          <label class="mirar"><input type="checkbox" bind:checked={devolucion.reponer} />Lo van a reponer</label>
          {#if formDevolucion.error}<p class="error" role="alert">{formDevolucion.error}</p>{/if}
          <div class="fila">
            <button class="btn primario" disabled={formDevolucion.ocupado || !devolucion.almacen_id}>
              Apuntar la devolución
            </button>
            <button class="btn sutil" type="button" onclick={() => (devolviendo = 0)}>Cancelar</button>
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
          {#if p.lineas.some((l) => devolubles(l) > 0)}
            <button
              class="btn"
              type="button"
              onclick={() => {
                lote_id = null;
                devolucion = { cantidad: null, almacen_id: 0, motivo: '', reponer: false };
                devolviendo = p.lineas.find((l) => devolubles(l) > 0)?.id ?? 0;
              }}
            >
              Devolver algo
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
  .mirar {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  td.num {
    white-space: nowrap;
  }
  td .mirar {
    justify-content: flex-end;
    margin-top: 6px;
  }
  td input[type='number'] {
    width: 90px;
  }
</style>
