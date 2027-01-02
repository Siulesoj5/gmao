<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Esquema } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal, numero, sumarDias } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { type Articulo, type Autorizacion, type Datos, estadoDe, quedaDe } from './protegido.ts';
  import SelectorRepuesto from './SelectorRepuesto.svelte';

  /** Lo que no se puede gastar sin permiso y los permisos que se han pedido: de un repuesto en su ficha, o de todos. */
  let { repuestoId = 0, unidad = '' }: { repuestoId?: number; unidad?: string } = $props();
  const sesion = leerSesion();
  const gestiona = sesion.puede('almacen.gestionar');
  const puedePedir = gestiona || sesion.puede('almacen.consumir') || sesion.puede('ordenes.planificar');
  let version = $state(0);
  const datos = $derived.by(() => {
    void version;
    return api('GET', '/api/almacen/protegido', { query: repuestoId ? { repuesto_id: repuestoId } : {} });
  });
  let repuestos = $state.raw<Esquema<'Repuesto'>[]>([]);
  const form = new EstadoForm();
  const hecho = (texto: string) => {
    avisos.ok(texto);
    abierto = '';
    version++;
  };
  /** Qué formulario está abierto: el de proteger, el de pedir permiso de un repuesto o el motivo de un permiso. */
  let abierto = $state('');
  let p = $state({ repuesto_id: 0, cantidad: 1 as number | null, dos_personas: false, motivo: '' });
  let q = $state({ orden: null as number | null, cantidad: 1 as number | null, hasta: '', motivo: '' });
  let respuesta = $state('');

  function abrirProteger(x?: Articulo) {
    form.error = '';
    p = {
      ...{ repuesto_id: x?.id ?? repuestoId, cantidad: x?.protegida ?? 1 },
      ...{ dos_personas: x?.dos_personas ?? false, motivo: x?.motivo ?? '' },
    };
    abierto = `proteger-${x?.id ?? 0}`;
    if (!x && !repuestoId && !repuestos.length)
      void api('GET', '/api/almacen/repuestos')
        .then((l) => (repuestos = l))
        .catch(() => undefined);
  }
  function proteger(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/almacen/protegido', { body: { ...$state.snapshot(p), cantidad: p.cantidad ?? 0 } });
      hecho(p.cantidad ? 'Protegido' : 'Ya no está protegido');
    });
  }
  function abrirPedir(x: Articulo) {
    form.error = '';
    q = { orden: null, cantidad: 1, hasta: sumarDias(fechaLocal(), 7), motivo: '' };
    abierto = `pedir-${x.id}`;
  }
  function pedir(e: SubmitEvent, x: Articulo) {
    e.preventDefault();
    void form.run(async () => {
      const r = await api('POST', '/api/almacen/protegido/autorizaciones', {
        body: {
          ...{ repuesto_id: x.id, orden_id: q.orden || null, cantidad: q.cantidad ?? 0 },
          ...{ hasta: q.hasta, motivo: q.motivo },
        },
      });
      hecho(r.vale ? 'Permiso dado' : 'Permiso pedido');
    });
  }
  const decidir = (a: Autorizacion, vale: boolean) =>
    void form.run(async () => {
      await api('POST', '/api/almacen/protegido/autorizaciones/{id}/decision', {
        params: { id: a.id },
        body: { vale, respuesta: vale ? '' : respuesta },
      });
      hecho(vale ? 'Permiso dado' : 'No aceptado');
    });
  const retirar = (a: Autorizacion) =>
    void form.run(async () => {
      await api('POST', '/api/almacen/protegido/autorizaciones/{id}/retirar', {
        params: { id: a.id },
        body: { motivo: respuesta },
      });
      hecho('Permiso retirado');
    });
  const partes = (x: Articulo) =>
    [
      { nombre: 'Libre', n: x.libre, clase: 'libre' },
      { nombre: 'Con permiso', n: x.con_permiso, clase: 'permiso' },
      { nombre: 'Reservado', n: x.reservado, clase: 'reservado' },
    ] as const;
</script>

{#snippet errorForm()}
  {#if form.error}<p class="error ancha" role="alert">{form.error}</p>{/if}
{/snippet}

{#snippet formProteger(deUno: string)}
  <form class="rejilla-corta" onsubmit={proteger}>
    {#if !p.repuesto_id || abierto === 'proteger-0'}
      {#if !repuestoId}
        <label class="ancha">
          <span>Repuesto</span>
          <SelectorRepuesto bind:valor={p.repuesto_id} bind:lista={repuestos} />
        </label>
      {/if}
    {/if}
    <label>
      <span>Cuánto se protege {deUno ? `(${deUno})` : ''}</span>
      <input type="number" min="0" step="any" required bind:value={p.cantidad} />
    </label>
    <label>
      <span>Por qué</span>
      <input required maxlength="300" placeholder="Para qué se guarda" bind:value={p.motivo} />
    </label>
    <label class="marca ancha">
      <input type="checkbox" bind:checked={p.dos_personas} />
      El permiso lo tiene que dar otra persona, no quien lo pide ni quien lo saca
    </label>
    {@render errorForm()}
    <div class="fila ancha">
      <button class="btn primario" disabled={form.ocupado || !p.repuesto_id}>Guardar</button>
      <button class="btn" type="button" onclick={() => (abierto = '')}>Cancelar</button>
      {#if p.cantidad === 0}<small class="muted">Con cero deja de estar protegido.</small>{/if}
    </div>
  </form>
{/snippet}

{#snippet permiso(a: Autorizacion, hoy: string, suelto: boolean)}
  {@const e = estadoDe(a, hoy)}
  <li>
    <div class="fila">
      <span class="que">
        <b>{numero(a.cantidad)} {a.unidad}</b>
        {#if suelto}de <a href={resolve('/almacen/[id]', { id: String(a.repuesto_id) })}>{a.repuesto}</a>{/if}
        {#if a.orden_id}
          para la <a href={resolve('/ordenes/[id]', { id: String(a.orden_id) })}>orden {a.orden_id}</a>
          <span class="muted">{a.maquina ?? ''} · {a.orden ?? ''}</span>
        {/if}
      </span>
      <span class="chapa {e.tono}">{e.texto}</span>
      {#if gestiona && a.estado === 'pedida'}
        <button class="btn primario" type="button" disabled={form.ocupado} onclick={() => decidir(a, true)}>
          Vale
        </button>
        <button class="btn sutil" type="button" onclick={() => ((abierto = `no-${a.id}`), (respuesta = ''))}>
          No vale
        </button>
      {:else if gestiona && e.tono === 'bien'}
        <button
          class="btn sutil"
          type="button"
          aria-label="Retirar el permiso de {a.repuesto}"
          onclick={() => ((abierto = `no-${a.id}`), (respuesta = ''))}
        >
          Retirar
        </button>
      {/if}
    </div>
    <small class="muted">
      {a.motivo}. {a.pedido_por ?? 'Alguien'}, {fecha(a.creado)}. Hasta el {fecha(a.hasta)}.
      {#if a.usado}Usado {numero(a.usado)}, quedan {numero(quedaDe(a))}.{/if}
      {#if a.decidido_por && a.decidido_por_id !== a.pedido_por_id}Decidió {a.decidido_por}.{/if}
      {a.respuesta ? `${a.respuesta}.` : ''}
    </small>
    {#if abierto === `no-${a.id}`}
      <div class="fila">
        <input aria-label="Por qué no" placeholder="Por qué" maxlength="300" bind:value={respuesta} />
        <button
          class="btn"
          type="button"
          disabled={form.ocupado || !respuesta.trim()}
          onclick={() => (a.estado === 'pedida' ? decidir(a, false) : retirar(a))}
        >
          {a.estado === 'pedida' ? 'No aceptar' : 'Retirar'}
        </button>
        <button class="btn sutil" type="button" onclick={() => (abierto = '')}>Cancelar</button>
      </div>
    {/if}
  </li>
{/snippet}

{#snippet lista(d: Datos)}
  {@const esperan = d.autorizaciones.filter((a) => a.estado === 'pedida')}
  {@const valen = d.autorizaciones.filter((a) => estadoDe(a, d.hoy).tono === 'bien')}
  {@const otras = d.autorizaciones.filter((a) => !esperan.includes(a) && !valen.includes(a))}
  {#each [{ t: 'Permisos por decidir', l: esperan }, { t: 'Permisos que valen', l: valen }] as g (g.t)}
    {#if g.l.length}
      <h3>{g.t}</h3>
      <ul>
        {#each g.l as a (a.id)}{@render permiso(a, d.hoy, !repuestoId)}{/each}
      </ul>
    {/if}
  {/each}
  {#if form.error && !abierto}{@render errorForm()}{/if}
  {#if otras.length || d.antes.length}
    <details>
      <summary class="muted">Lo de antes ({otras.length + d.antes.length})</summary>
      <ul>
        {#each otras as a (a.id)}{@render permiso(a, d.hoy, !repuestoId)}{/each}
        {#each d.antes as x (x.id)}
          <li>
            <small class="muted">
              {x.repuesto}: {numero(x.cantidad)}
              {x.unidad} protegidos del {fecha(x.creado)} al {fecha(x.retirado)}. {x.motivo}.
              {x.usuario ? `Lo cambió ${x.usuario}.` : ''}
            </small>
          </li>
        {/each}
      </ul>
    </details>
  {/if}
{/snippet}

<Cargando promesa={datos} callado={repuestoId > 0}>
  {#snippet children(d)}
    {#if repuestoId}
      {#if d.articulos.length || gestiona || d.autorizaciones.length}
        <h2 class="doc-seccion" id="protegido"><Icono nombre="lock" tamano={17} />Protegido</h2>
      {/if}
    {/if}
    <ul>
      {#each d.articulos as x (x.id)}
        <li>
          <div class="fila">
            <span class="que">
              {#if !repuestoId}
                <a href={resolve('/almacen/[id]', { id: String(x.id) })}>{x.codigo}</a>
                <span class="muted">{x.descripcion}</span>
              {:else}{numero(x.protegida)} {x.unidad} no se gastan sin permiso{/if}
            </span>
            {#if x.falta}<span class="chapa alerta">Faltan {numero(x.falta)}</span>{/if}
            {#if puedePedir}
              <button
                class="btn sutil"
                type="button"
                aria-label="Permiso para {x.codigo}"
                onclick={() => abrirPedir(x)}
              >
                {gestiona && !x.dos_personas ? 'Dar permiso' : 'Pedir permiso'}
              </button>
            {/if}
            {#if gestiona}
              <button class="btn sutil" type="button" aria-label="Cambiar {x.codigo}" onclick={() => abrirProteger(x)}>
                Cambiar
              </button>
            {/if}
          </div>
          <div class="barra" aria-hidden="true">
            {#each partes(x) as t (t.nombre)}
              {#if t.n}<span class={t.clase} style:flex-grow={t.n}></span>{/if}
            {/each}
          </div>
          <p class="partes">
            <span>Hay <b>{numero(x.hay)}</b> {x.unidad}</span>
            {#each partes(x) as t (t.nombre)}
              <span><i class={t.clase}></i>{t.nombre} <b>{numero(t.n)}</b></span>
            {/each}
            {#if x.comprometido}<span class="toca">{numero(x.comprometido)} de lo reservado estaba protegido</span>{/if}
          </p>
          <small class="muted">
            {repuestoId ? '' : `Protegido: ${numero(x.protegida)} ${x.unidad}. `}{x.motivo}. {x.usuario ?? ''}, {fecha(
              x.creado,
            )}.{x.dos_personas ? ' El permiso lo da otra persona.' : ''}
          </small>
          {#each x.avisos as aviso (aviso)}<small class="toca">{aviso}.</small>{/each}
          {#if abierto === `proteger-${x.id}`}{@render formProteger(x.unidad)}{/if}
          {#if abierto === `pedir-${x.id}`}
            <form class="rejilla-corta" onsubmit={(e) => pedir(e, x)}>
              <label>
                <span>Cuánto ({x.unidad})</span>
                <input type="number" min="0.001" max={x.protegida} step="any" required bind:value={q.cantidad} />
              </label>
              <label>
                <span>Número de la orden</span>
                <input type="number" min="1" step="1" placeholder="Si es para una" bind:value={q.orden} />
              </label>
              <label><span>Hasta cuándo</span><CampoFecha required bind:value={q.hasta} /></label>
              <label><span>Para qué</span><input required maxlength="300" bind:value={q.motivo} /></label>
              {@render errorForm()}
              <div class="fila ancha">
                <button class="btn primario" disabled={form.ocupado || !q.hasta}>
                  {gestiona && !x.dos_personas ? 'Dar permiso' : 'Pedir permiso'}
                </button>
                <button class="btn" type="button" onclick={() => (abierto = '')}>Cancelar</button>
              </div>
            </form>
          {/if}
        </li>
      {:else}
        {#if !repuestoId}<li class="muted">No hay nada protegido.</li>{/if}
      {/each}
    </ul>
    {#if gestiona && !(repuestoId && d.articulos.length)}
      {#if abierto === 'proteger-0'}{@render formProteger(unidad)}
      {:else}
        <button class="btn" type="button" onclick={() => abrirProteger()}>
          {repuestoId ? 'Proteger una cantidad' : 'Proteger un repuesto'}
        </button>
      {/if}
    {/if}
    {@render lista(d)}
  {/snippet}
</Cargando>

<style>
  ul {
    list-style: none;
    margin: 0 0 12px;
    padding: 0;
  }
  li {
    padding: 12px 0;
    border-bottom: 1px solid var(--border);
  }
  .que {
    flex: 1 1 180px;
  }
  small {
    display: block;
  }
  .toca {
    color: var(--warn);
  }
  .barra {
    display: flex;
    gap: 2px;
    height: 10px;
    margin: 10px 0 6px;
    border-radius: 5px;
    overflow: hidden;
    background: var(--border);
  }
  .barra span {
    flex-basis: 0;
  }
  .libre {
    background: var(--ok);
  }
  .permiso {
    background: var(--warn);
  }
  .reservado {
    background: var(--serie-1);
  }
  .partes {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
    margin: 0 0 4px;
  }
  .partes i {
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 6px;
    border-radius: 3px;
  }
  li input {
    flex: 1 1 180px;
    min-width: 0;
  }
  .rejilla-corta {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
    gap: 10px;
    margin: 10px 0;
  }
  .rejilla-corta label {
    display: grid;
    gap: 4px;
    align-content: start;
  }
  .rejilla-corta label:not(.marca) > :global(:not(span)) {
    width: 100%;
    min-width: 0;
  }
  .rejilla-corta .marca {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .marca input {
    flex: none;
  }
  .ancha {
    grid-column: 1 / -1;
  }
</style>
