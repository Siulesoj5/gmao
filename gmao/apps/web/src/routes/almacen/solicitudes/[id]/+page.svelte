<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, type Esquema } from '#lib/api/client.ts';
  import FormSolicitud from '#lib/features/almacen/FormSolicitud.svelte';
  import OfertasMaterial from '#lib/features/almacen/OfertasMaterial.svelte';
  import SelectorRepuesto from '#lib/features/almacen/SelectorRepuesto.svelte';
  import { PASOS, SITUACIONES, type Solicitud } from '#lib/features/almacen/solicitudes.ts';
  import SelectorProveedor from '#lib/features/proveedores/SelectorProveedor.svelte';
  import { ESTADOS_PEDIDO, tonoPedido } from '#lib/features/proveedores/etiquetas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fecha, fechaHora, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { cantidadDe } from '#lib/ui/valores-campo.ts';

  /** Una solicitud de compra: se decide cuánto se compra de cada cosa y de lo aprobado salen los pedidos. */
  const sesion = leerSesion();
  const gestiona = sesion.puede('almacen.gestionar');
  const id = $derived(Number(page.params.id));
  const params = $derived({ id });
  let sol = $state.raw<Solicitud | null>(null);
  let repuestos = $state.raw<Esquema<'Repuesto'>[]>([]);
  let editando = $state(false);
  let comentario = $state('');
  let aprobadas = $state<Record<number, number | null>>({});
  let compra = $state<Record<number, { proveedor_id: number; cantidad: number | null; repuesto_id: number }>>({});
  const form = new EstadoForm();

  async function leer() {
    const s = await api('GET', '/api/almacen/solicitudes/{id}', { params });
    if (!repuestos.length) repuestos = await api('GET', '/api/almacen/repuestos').catch(() => []);
    aprobadas = Object.fromEntries(s.lineas.map((l) => [l.id, l.cantidad]));
    compra = Object.fromEntries(
      s.lineas.map((l) => [
        l.id,
        { proveedor_id: l.proveedor_id ?? 0, cantidad: l.por_pedir, repuesto_id: l.repuesto_id ?? 0 },
      ]),
    );
    comentario = '';
    sol = s;
  }
  const carga = $derived((void id, leer()));
  const recorta = $derived(sol?.lineas.some((l) => (aprobadas[l.id] ?? 0) < l.cantidad) ?? false);
  const importe = $derived(sol?.lineas.reduce((n, l) => n + (aprobadas[l.id] ?? 0) * l.precio, 0) ?? 0);

  function decidir(e: SubmitEvent) {
    e.preventDefault();
    const decision = (e.submitter as HTMLButtonElement | null)?.value === 'rechazar' ? 'rechazar' : 'aprobar';
    void form.run(async () => {
      await api('POST', '/api/almacen/solicitudes/{id}/decision', {
        params,
        body: {
          ...{ decision, comentario: comentario.trim() },
          ...(decision === 'aprobar'
            ? { lineas: Object.entries(aprobadas).map(([l, n]) => ({ linea_id: Number(l), cantidad: n ?? 0 })) }
            : {}),
        },
      });
      avisos.ok(decision === 'aprobar' ? 'Aprobada' : 'Rechazada');
      await leer();
    });
  }
  function pedir(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const lineas = Object.entries(compra)
        .filter(([, x]) => x.cantidad)
        .map(([l, x]) => ({
          ...{ linea_id: Number(l), proveedor_id: x.proveedor_id, cantidad: x.cantidad ?? 0 },
          repuesto_id: x.repuesto_id || null,
        }));
      const r = await api('POST', '/api/almacen/solicitudes/{id}/pedir', { params, body: { lineas } });
      avisos.ok(
        r.pedidos.length === 1
          ? `Está en el pedido ${r.pedidos[0]!.id}, en borrador`
          : `Está en ${r.pedidos.length} pedidos en borrador`,
      );
      await leer();
    });
  }
  let seguro = $state(false);
  function cancelar() {
    if (!seguro) {
      seguro = true;
      return;
    }
    void form.run(async () => {
      await api('POST', '/api/almacen/solicitudes/{id}/cancelar', { params });
      avisos.ok('Solicitud cancelada');
      seguro = false;
      await leer();
    });
  }
</script>

{#if editando && sol}
  <FormSolicitud
    solicitud={sol}
    {repuestos}
    alGuardar={() => {
      editando = false;
      void leer();
    }}
    alCancelar={() => (editando = false)}
  />
{:else}
  <p><a href={resolve('/almacen/solicitudes')}>← Solicitudes de compra</a></p>
  <Cargando promesa={carga}>
    {#if sol}
      {@const s = sol}
      {@const comprando = gestiona && s.lineas.some((l) => l.por_pedir > 0)}
      <h1>Solicitud de compra {s.id}</h1>
      <p>
        <span class="chapa {SITUACIONES[s.situacion].tono}">{SITUACIONES[s.situacion].nombre}</span>
        {s.creado_por ?? ''} · {fechaHora(s.creado)}{s.para_cuando ? ` · Hace falta el ${fecha(s.para_cuando)}` : ''}
        {#if s.orden_id}
          · <a href={resolve('/ordenes/[id]', { id: String(s.orden_id) })}>Orden de trabajo {s.orden_id}</a>
        {/if}
      </p>
      <p class="motivo">«{s.motivo}»</p>

      <ul class="lineas">
        {#each s.lineas as l (l.id)}
          <li>
            <div class="que">
              {#if l.repuesto_id}
                <a href={resolve('/almacen/[id]', { id: String(l.repuesto_id) })}>{l.descripcion}</a>
                <span class="muted">{l.codigo}</span>
              {:else}
                <span>{l.descripcion}</span><span class="muted">No está en el catálogo</span>
              {/if}
            </div>
            <div>
              <strong>{numero(l.cantidad)} {l.unidad}</strong>
              <span class="muted">a {euros(l.precio)}</span>
              {#if l.aprobada !== null && s.estado === 'aprobada'}
                <div class="muted">
                  {l.aprobada < l.cantidad ? `Aprobado: ${numero(l.aprobada)}. ` : ''}{l.pedida
                    ? `Pedido: ${numero(l.pedida)}. Ha llegado: ${numero(l.recibida)}.`
                    : l.aprobada
                      ? 'Sin pedir todavía.'
                      : 'No se compra.'}
                </div>
              {/if}
            </div>
            {#if s.puede_decidir}
              <label class="cuanto">
                Se compran
                <input
                  type="number"
                  {...cantidadDe(l.unidad, true)}
                  max={l.cantidad}
                  aria-label="Cuánto se compra de {l.descripcion}"
                  bind:value={aprobadas[l.id]}
                />
              </label>
            {/if}
          </li>
        {/each}
      </ul>

      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      {#if s.puede_decidir}
        <form class="cierre" onsubmit={decidir}>
          <h2>¿Se compra?</h2>
          <label>
            {recorta ? 'Por qué no se aprueba todo' : 'Comentario (obligatorio si no se compra)'}
            <input required={recorta} maxlength="500" bind:value={comentario} />
          </label>
          <div class="fila">
            <button class="btn primario" value="aprobar" disabled={form.ocupado || !importe}>
              Aprobar {euros(importe)}
            </button>
            <button class="btn" value="rechazar" formnovalidate disabled={form.ocupado}>No se compra</button>
          </div>
        </form>
      {:else if s.estado === 'pendiente'}
        <p class="muted">Falta que alguien decida si se compra. No puede ser quien lo pide.</p>
      {/if}

      {#if s.estado === 'aprobada' && (gestiona || sesion.puede('compras.aprobar'))}
        {#key s}<OfertasMaterial solicitud={s} bind:repuestos alCambiar={() => void leer()} />{/key}
      {/if}

      {#if comprando}
        {#if s.ofertas_recibidas}
          <details><summary>Pasarlo a un pedido sin usar las ofertas</summary>{@render aPedido(s)}</details>
        {:else}
          <h2>Pasarlo a un pedido</h2>
          {@render aPedido(s)}
        {/if}
      {/if}

      {#if s.pedidos.length}
        <h2>Pedidos</h2>
        <ul class="simple">
          {#each s.pedidos as p (p.id)}
            <li>
              <a href={resolve('/almacen/pedidos/[id]', { id: String(p.id) })}>Pedido {p.id}</a> · {p.proveedor}
              <span class="chapa {tonoPedido(p.estado)}">{ESTADOS_PEDIDO[p.estado]}</span>
            </li>
          {/each}
        </ul>
      {/if}

      <h2>Qué ha pasado</h2>
      <ul class="simple">
        {#each s.pasos as p, i (i)}
          <li>
            {PASOS[p.paso]}
            {p.usuario ?? 'alguien que ya no está'} · {fechaHora(p.creado)}{p.paso === 'aprobada'
              ? ` · ${euros(p.importe)}`
              : ''}{p.comentario ? `. «${p.comentario}»` : ''}
          </li>
        {/each}
      </ul>
      <p class="fila">
        {#if s.puede_corregir}
          <button class="btn" type="button" onclick={() => (editando = true)}>Corregirla</button>
        {/if}
        {#if s.puede_cancelar}
          <button class="btn sutil" type="button" disabled={form.ocupado} onclick={cancelar}>
            {seguro ? 'Pulsa otra vez para cancelarla' : 'Ya no hace falta'}
          </button>
        {/if}
      </p>
    {/if}
  </Cargando>
{/if}

{#snippet aPedido(s: Solicitud)}
  <form class="cierre ancha" onsubmit={pedir}>
    {#each s.lineas.filter((l) => l.por_pedir > 0) as l (l.id)}
      {@const x = compra[l.id]}
      {#if x}
        <fieldset>
          <legend>{l.descripcion}</legend>
          {#if !l.repuesto_id}
            <label>
              Qué artículo es (si no está, añádelo)
              <SelectorRepuesto bind:valor={x.repuesto_id} bind:lista={repuestos} />
            </label>
          {/if}
          <label>A quién se compra<SelectorProveedor required bind:valor={x.proveedor_id} /></label>
          <label>
            Cuánto
            <input
              type="number"
              {...cantidadDe(l.unidad, true)}
              max={l.por_pedir}
              aria-label="Cuánto se pide de {l.descripcion}"
              bind:value={x.cantidad}
            />
          </label>
        </fieldset>
      {/if}
    {/each}
    <p class="muted">Queda en borrador: se repasa y se envía desde el pedido.</p>
    <div><button class="btn primario" disabled={form.ocupado}>Pasarlo a un pedido</button></div>
  </form>
{/snippet}

<style>
  .motivo {
    max-width: 70ch;
  }
  .lineas,
  .simple {
    list-style: none;
    padding: 0;
  }
  .lineas li {
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) auto;
    gap: 8px 20px;
    align-items: center;
    padding: 12px 0;
    border-bottom: 1px solid var(--border);
  }
  .simple li {
    padding: 4px 0;
  }
  .que {
    display: grid;
  }
  .cuanto {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .cuanto input {
    width: 90px;
  }
  .cierre {
    display: grid;
    gap: 12px;
    max-width: 620px;
    margin: 24px 0;
  }
  .cierre h2,
  .cierre p {
    margin: 0;
  }
  .cierre label {
    display: grid;
    gap: 4px;
    min-width: 0;
  }
  .ancha {
    max-width: 860px;
  }
  fieldset {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
    gap: 12px;
    margin: 0;
    padding: 12px 14px;
    border: 1px solid var(--border);
    border-radius: 8px;
  }
  fieldset :global(select),
  fieldset input {
    width: 100%;
  }
  @media (max-width: 640px) {
    .lineas li {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
