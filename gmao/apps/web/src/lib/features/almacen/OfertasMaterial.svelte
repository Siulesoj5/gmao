<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, type Esquema } from '#lib/api/client.ts';
  import SelectorRepuesto from '#lib/features/almacen/SelectorRepuesto.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fecha, fechaHora, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { cantidadDe } from '#lib/ui/valores-campo.ts';
  import { ESTADOS, mensaje, type OfertaMaterial, type Orden, ORDENES, ordenar, propuesta } from './ofertas.ts';
  import type { Solicitud } from './solicitudes.ts';

  /** Pedir precio de lo aprobado a varios proveedores, apuntar lo que contestan, compararlo y elegir. */
  let {
    solicitud,
    repuestos = $bindable(),
    alCambiar,
  }: { solicitud: Solicitud; repuestos: Esquema<'Repuesto'>[]; alCambiar: () => void } = $props();
  const params = $derived({ id: solicitud.id });
  const carga = $derived(api('GET', '/api/almacen/solicitudes/{id}/ofertas', { params }));
  const hoy = fechaLocal();
  const form = new EstadoForm();
  let abierto = $state<'pedir' | 'apuntar' | 'elegir' | null>(null);
  let por = $state<Orden>('precio');
  const lista = $derived(abierto === 'pedir' ? api('GET', '/api/proveedores') : null);

  let proveedores = $state<number[]>([]);
  let limite = $state('');

  let cual = $state<OfertaMaterial | null>(null);
  let datos = $state({
    ...{ portes: null as number | null, plazo_dias: null as number | null, garantia_meses: null as number | null },
    ...{ valida_hasta: '', referencia: '', condiciones: '' },
  });
  let precios = $state<Record<number, { precio: number | null; cantidad: number | null; diferencia: string }>>({});

  let cuanto = $state<Record<number, number | null>>({});
  let articulo = $state<Record<number, number>>({});
  let motivo = $state('');

  const aprobadas = $derived(solicitud.lineas.filter((l) => l.aprobada));
  const queda = $derived(solicitud.lineas.some((l) => l.por_pedir > 0));
  const dias = (n: number | null) => (n === null ? '—' : n === 1 ? '1 día' : `${n} días`);
  const meses = (n: number | null) => (n === null ? '—' : n === 1 ? '1 mes' : `${n} meses`);

  function apuntar(o: OfertaMaterial) {
    [abierto, cual, form.error] = ['apuntar', o, ''];
    datos = {
      ...{ portes: o.recibida ? o.portes : null, plazo_dias: o.plazo_dias, garantia_meses: o.garantia_meses },
      ...{ valida_hasta: o.valida_hasta ?? '', referencia: o.referencia, condiciones: o.condiciones },
    };
    precios = Object.fromEntries(
      aprobadas.map((l) => {
        const x = o.lineas.find((y) => y.linea_id === l.id);
        return [
          l.id,
          { precio: x?.precio ?? null, cantidad: x?.cantidad ?? l.aprobada, diferencia: x?.diferencia ?? '' },
        ];
      }),
    );
  }
  function elegir(ofertas: readonly OfertaMaterial[]) {
    [abierto, motivo, form.error] = ['elegir', '', ''];
    cuanto = propuesta(solicitud, ofertas);
    articulo = Object.fromEntries(solicitud.lineas.map((l) => [l.id, l.repuesto_id ?? 0]));
  }
  const enviar = (que: () => Promise<unknown>, texto: string) => (e: Event) => {
    e.preventDefault();
    void form.run(async () => {
      await que();
      avisos.ok(texto);
      [abierto, proveedores] = [null, []];
      alCambiar();
    });
  };
  const guardarPeticion = enviar(
    () =>
      api('POST', '/api/almacen/solicitudes/{id}/ofertas', { params, body: { proveedores, limite: limite || null } }),
    'Apuntado a quién se ha pedido precio',
  );
  const deOferta = $derived({ id: solicitud.id, oferta: cual?.id ?? 0 });
  const guardarOferta = enviar(
    () =>
      api('PUT', '/api/almacen/solicitudes/{id}/ofertas/{oferta}', {
        params: deOferta,
        body: {
          ...datos,
          valida_hasta: datos.valida_hasta || null,
          lineas: Object.entries(precios)
            .filter(([, x]) => x.precio !== null && x.precio !== undefined)
            .map(([id, x]) => ({
              ...{ linea_id: Number(id), precio: x.precio ?? 0 },
              ...{ cantidad: x.cantidad ?? 0, diferencia: x.diferencia.trim() },
            })),
        },
      }),
    'Oferta apuntada',
  );
  const noContesta = enviar(
    () => api('PUT', '/api/almacen/solicitudes/{id}/ofertas/{oferta}', { params: deOferta, body: { no_llega: true } }),
    'Guardado',
  );
  const comprar = (ofertas: readonly OfertaMaterial[]) =>
    enviar(
      () =>
        api('POST', '/api/almacen/solicitudes/{id}/ofertas/elegir', {
          params,
          body: {
            motivo: motivo.trim(),
            lineas: ofertas
              .flatMap((o) => o.lineas)
              .filter((l) => cuanto[l.id])
              .map((l) => ({
                ...{ oferta_linea_id: l.id, cantidad: cuanto[l.id] ?? 0 },
                repuesto_id: articulo[l.linea_id] || null,
              })),
          },
        }),
      'Está en los pedidos, en borrador',
    );
  const total = (ofertas: readonly OfertaMaterial[]) =>
    ofertas.reduce((n, o) => {
      const suyas = o.lineas.filter((l) => cuanto[l.id]);
      return n + suyas.reduce((m, l) => m + (cuanto[l.id] ?? 0) * l.precio, suyas.length ? o.portes : 0);
    }, 0);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(mensaje(solicitud, limite ? fecha(limite) : ''));
      avisos.ok('Mensaje copiado');
    } catch {
      avisos.show('No se ha podido copiar', 'error');
    }
  }
</script>

<Cargando promesa={carga}>
  {#snippet children(r)}
    {@const vivas = r.ofertas.filter((o) => o.estado === 'recibida' && !o.caducada)}
    {#if r.ofertas.length || (r.puede && queda)}
      <section>
        <h2>Precios de varios proveedores</h2>
        {#if r.ofertas.length}
          {#if r.ofertas.filter((o) => o.estado === 'recibida').length > 1}
            <select aria-label="En qué orden" bind:value={por}>
              {#each Object.entries(ORDENES) as [k, nombre] (k)}<option value={k}>{nombre}</option>{/each}
            </select>
          {/if}
          <div class="tabla-ancha">
            <table>
              <thead>
                <tr>
                  <th>Proveedor</th><th class="num">Todo, con portes</th><th>Plazo</th><th>Garantía</th>
                  <th>Valoración</th>
                </tr>
              </thead>
              <tbody>
                {#each ordenar(r.ofertas, por) as o (o.id)}
                  <tr class:vieja={o.estado === 'sustituida' || o.estado === 'no_recibida'}>
                    <td>
                      {o.proveedor} <span class="chapa {ESTADOS[o.estado].tono}">{ESTADOS[o.estado].nombre}</span>
                      {#if o.estado === 'pedida' && o.limite}
                        <span class="sub" class:mal={o.limite < hoy}>
                          {o.limite < hoy ? 'Tenía que contestar antes del' : 'Tiene hasta el'}
                          {fecha(o.limite)}
                        </span>
                      {/if}
                      {#if o.estado === 'recibida'}
                        {#if o.valida_hasta}
                          <span class="sub" class:mal={o.caducada}>
                            {o.caducada ? 'Caducó' : 'Vale hasta'} el {fecha(o.valida_hasta)}
                          </span>
                        {/if}
                        {#if o.faltan}
                          <span class="sub mal">
                            Le {o.faltan === 1 ? 'falta una cosa' : `faltan ${o.faltan} cosas`}, del todo o en parte
                          </span>
                        {/if}
                        {#if o.distintas}
                          <span class="sub mal">
                            {o.distintas === 1
                              ? 'Una cosa no es justo la pedida'
                              : `${o.distintas} cosas no son justo las pedidas`}
                          </span>
                        {/if}
                        {#if o.condiciones}<span class="sub">{o.condiciones}</span>{/if}
                      {/if}
                      {#if !o.homologado}<span class="sub">No está homologado</span>{/if}
                      {#if r.puede && ['pedida', 'recibida'].includes(o.estado)}
                        <button class="btn suyo" type="button" onclick={() => apuntar(o)}>
                          {o.estado === 'pedida' ? 'Apuntar lo que dice' : 'La ha cambiado'}
                        </button>
                      {/if}
                    </td>
                    <td class="num">
                      {o.total === null ? '—' : euros(o.total)}
                      {#if o.portes}<span class="sub">{euros(o.portes)} de portes</span>{/if}
                    </td>
                    <td>{dias(o.plazo_dias)}</td>
                    <td>{meses(o.garantia_meses)}</td>
                    <td>{o.valoracion === null ? '—' : `${numero(o.valoracion)} de 100`}</td>
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {:else}
          <p class="muted">Se puede pedir precio a varios y comprar a quien más convenga. No es obligatorio.</p>
        {/if}

        {#if r.puede && queda && !abierto}
          <div class="fila mas">
            {#if vivas.length}
              <button class="btn primario" type="button" onclick={() => elegir(vivas)}>Elegir a quién se compra</button>
            {/if}
            <button class="btn" type="button" onclick={() => (abierto = 'pedir')}>
              {r.ofertas.length ? 'Pedir precio a otro' : 'Pedir precio a varios'}
            </button>
          </div>
        {/if}

        {#if abierto === 'pedir'}
          {@const ya = r.ofertas.filter((o) => ['pedida', 'recibida'].includes(o.estado)).map((o) => o.proveedor_id)}
          <form onsubmit={guardarPeticion}>
            <fieldset>
              <legend>A quién</legend>
              {#await lista then l}
                {#each (l ?? []).filter((p) => p.activo && !ya.includes(p.id)) as p (p.id)}
                  <label class="opcion">
                    <input type="checkbox" value={p.id} bind:group={proveedores} />
                    <span>
                      {p.nombre}
                      {#if !p.homologacion_vigente}<span class="muted">No está homologado</span>{/if}
                    </span>
                  </label>
                {:else}
                  <p class="muted">No queda ningún proveedor a quien pedirle.</p>
                {/each}
              {/await}
            </fieldset>
            <label class="corto">
              Hasta cuándo pueden contestar <CampoFecha bind:value={limite} min={hoy} />
            </label>
            <p class="muted">
              Aquí queda apuntado a quién se le pide. El mensaje se lo mandas tú:
              <button class="btn" type="button" onclick={copiar}>Copiar el mensaje</button>
            </p>
            {@render botones('Guardar', !proveedores.length)}
          </form>
        {:else if abierto === 'apuntar' && cual}
          <form onsubmit={guardarOferta}>
            <h3>Lo que ofrece {cual.proveedor}</h3>
            {#each aprobadas as l (l.id)}
              {@const x = precios[l.id]}
              {#if x}
                <fieldset class="caja">
                  <legend>{numero(l.aprobada ?? 0)} {l.unidad} de {l.descripcion}</legend>
                  <label>
                    Precio de cada uno, sin IVA (€)
                    <input
                      type="number"
                      min="0"
                      step="0.0001"
                      placeholder="No lo tiene"
                      aria-label="Precio de {l.descripcion}"
                      bind:value={x.precio}
                    />
                  </label>
                  <label>
                    Cuántos tiene
                    <input
                      type="number"
                      {...cantidadDe(l.unidad)}
                      aria-label="Cuántos tiene de {l.descripcion}"
                      bind:value={x.cantidad}
                    />
                  </label>
                  <label>
                    Si no es justo lo pedido, en qué cambia
                    <input maxlength="300" placeholder="Otra marca, otra medida…" bind:value={x.diferencia} />
                  </label>
                </fieldset>
              {/if}
            {/each}
            <div class="caja">
              <label>Portes sin IVA (€) <input type="number" min="0" step="0.01" bind:value={datos.portes} /></label>
              <label>
                Plazo (días) <input type="number" min="0" max="1000" step="1" bind:value={datos.plazo_dias} />
              </label>
              <label>
                Garantía (meses) <input type="number" min="0" max="240" step="1" bind:value={datos.garantia_meses} />
              </label>
              <label>Vale hasta <CampoFecha bind:value={datos.valida_hasta} /></label>
              <label>Su número <input maxlength="80" bind:value={datos.referencia} /></label>
              <label>Otras condiciones <input maxlength="1000" bind:value={datos.condiciones} /></label>
            </div>
            {@render botones('Guardar')}
            {#if cual.estado === 'pedida'}
              <button class="btn sutil" type="button" disabled={form.ocupado} onclick={noContesta}>
                No ha contestado
              </button>
            {/if}
          </form>
        {:else if abierto === 'elegir'}
          <form onsubmit={comprar(vivas)}>
            <h3>Cuánto se compra a cada uno</h3>
            <p class="muted">Está puesto lo más barato de cada cosa. Cámbialo si conviene otra forma.</p>
            {#each solicitud.lineas.filter((l) => l.por_pedir > 0) as l (l.id)}
              <fieldset>
                <legend>{l.descripcion}: hacen falta {numero(l.por_pedir)} {l.unidad}</legend>
                {#each vivas as o (o.id)}
                  {#each o.lineas.filter((x) => x.linea_id === l.id) as x (x.id)}
                    <label class="reparto">
                      <span>
                        {o.proveedor}, a {euros(x.precio)}
                        {#if x.cantidad < l.por_pedir}<span class="muted">Solo tiene {numero(x.cantidad)}</span>{/if}
                        {#if x.diferencia}<span class="muted">{x.diferencia}</span>{/if}
                      </span>
                      <input
                        type="number"
                        {...cantidadDe(l.unidad, true)}
                        max={Math.min(x.cantidad, l.por_pedir)}
                        aria-label="Cuánto de {l.descripcion} a {o.proveedor}"
                        bind:value={cuanto[x.id]}
                      />
                    </label>
                  {/each}
                {/each}
                {#if !l.repuesto_id}
                  <label>
                    Qué artículo del almacén es (si no está, añádelo)
                    <SelectorRepuesto
                      bind:valor={() => articulo[l.id] ?? 0, (v) => (articulo[l.id] = v)}
                      bind:lista={repuestos}
                    />
                  </label>
                {/if}
              </fieldset>
            {/each}
            <label>
              Por qué se elige así
              <input
                maxlength="300"
                placeholder="Hace falta si no es lo más barato o solo hay un precio"
                bind:value={motivo}
              />
            </label>
            <p>Cuesta <strong>{euros(total(vivas))}</strong> sin IVA, con los portes.</p>
            {@render botones('Pasarlo a pedidos', !total(vivas))}
          </form>
        {/if}

        {#if r.elecciones.length}
          <h3 class="mas">Lo que se ha elegido</h3>
          <ul>
            {#each r.elecciones as e, i (i)}
              <li>
                {numero(e.cantidad)}
                {e.unidad} de {e.descripcion} a {e.proveedor}{#if e.pedido_id}, en el
                  <a href={resolve('/almacen/pedidos/[id]', { id: String(e.pedido_id) })}>pedido {e.pedido_id}</a>{/if}.
                «{e.motivo}» <span class="muted">{e.usuario ?? ''} · {fechaHora(e.creado)}</span>
              </li>
            {/each}
          </ul>
        {/if}
      </section>
    {/if}
  {/snippet}
</Cargando>

{#snippet botones(texto: string, parado = false)}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado || parado}>{texto}</button>
    <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Cancelar</button>
  </div>
{/snippet}

<style>
  section {
    margin: 24px 0;
  }
  form {
    display: grid;
    gap: 14px;
    max-width: 860px;
    margin-top: 14px;
  }
  form p,
  h3 {
    margin: 0;
  }
  label:not(.opcion, .reparto) {
    display: grid;
    gap: 4px;
    align-content: start;
    min-width: 0;
  }
  .corto {
    max-width: 260px;
  }
  fieldset {
    display: grid;
    gap: 10px;
    min-width: 0;
    margin: 0;
    padding: 12px 14px;
    border: 1px solid var(--border);
    border-radius: 8px;
  }
  .caja {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 12px;
  }
  .caja input {
    width: 100%;
  }
  .opcion {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .reparto {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 130px;
    gap: 12px;
    align-items: center;
  }
  .sub,
  .reparto .muted {
    display: block;
    color: var(--muted);
    font-size: 13px;
  }
  .sub.mal {
    color: var(--danger);
  }
  .vieja {
    color: var(--muted);
  }
  .mas,
  section > ul {
    margin: 14px 0;
  }
  select {
    margin-bottom: 10px;
  }
  .suyo {
    display: block;
    margin-top: 6px;
  }
  section > ul {
    padding: 0;
    list-style: none;
  }
  li {
    padding: 4px 0;
  }
  @media (max-width: 720px) {
    td:first-child {
      min-width: 150px;
      max-width: 170px;
      white-space: normal;
    }
  }
</style>
