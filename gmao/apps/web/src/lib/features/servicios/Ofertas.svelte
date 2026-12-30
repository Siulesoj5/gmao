<script lang="ts">
  import { untrack } from 'svelte';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { ESTADOS_OFERTA, type Oferta, pideMotivo } from './vista.ts';

  /** Pedir precio a varios proveedores, apuntar lo que contestan y elegir. */
  let {
    orden,
    ofertas,
    puede,
    alCambiar,
  }: { orden: Respuesta<'/api/ordenes/{id}'>; ofertas: Oferta[]; puede: boolean; alCambiar: () => void } = $props();
  const o = untrack(() => orden);
  const hoy = fechaLocal();
  let abierto = $state<'pedir' | 'apuntar' | 'elegir' | null>(null);
  let cual = $state<Oferta | null>(null);
  const form = new EstadoForm();

  let proveedores = $state<number[]>([]);
  let pide = $state(untrack(() => orden.descripcion || orden.titulo));
  let limite = $state('');
  const lista = $derived(abierto === 'pedir' ? api('GET', '/api/proveedores') : null);
  const conOferta = $derived(
    ofertas.filter((x) => ['pedida', 'recibida', 'elegida'].includes(x.estado)).map((x) => x.proveedor_id),
  );

  let importe = $state<number | null>(null);
  let plazo_dias = $state<number | null>(null);
  let garantia_meses = $state<number | null>(null);
  let valida_hasta = $state('');
  let referencia = $state('');
  let excluye = $state('');
  let motivo = $state('');
  let porque = $state('');

  function abrir(que: 'apuntar' | 'elegir', x: Oferta) {
    [abierto, cual, motivo, form.error] = [que, x, '', ''];
    [importe, plazo_dias, garantia_meses] = [x.importe, x.plazo_dias, x.garantia_meses];
    [valida_hasta, referencia, excluye] = [x.valida_hasta ?? '', x.referencia, x.excluye];
  }
  const enviar = (que: () => Promise<unknown>, texto: string) => (e: Event) => {
    e.preventDefault();
    void form.run(async () => {
      await que();
      avisos.ok(texto);
      alCambiar();
    });
  };
  const params = $derived({ id: o.id, oferta: cual?.id ?? 0 });
  const pedir = enviar(
    () =>
      api('POST', '/api/ordenes/{id}/ofertas', {
        params: { id: o.id },
        body: { proveedores, pide: pide.trim(), limite: limite || null },
      }),
    'Ofertas pedidas',
  );
  const apuntar = enviar(
    () =>
      api('PUT', '/api/ordenes/{id}/ofertas/{oferta}', {
        params,
        body: {
          ...{ importe: importe ?? undefined, plazo_dias, garantia_meses },
          ...{ valida_hasta: valida_hasta || null, referencia, excluye },
        },
      }),
    'Oferta apuntada',
  );
  const noLlega = enviar(
    () => api('PUT', '/api/ordenes/{id}/ofertas/{oferta}', { params, body: { no_llega: true } }),
    'Guardado',
  );
  const elegir = enviar(
    () =>
      api('POST', '/api/ordenes/{id}/ofertas/{oferta}/elegir', {
        params,
        body: { motivo: motivo.trim(), ...(o.ejecucion === 'interna' ? { motivo_externalizacion: porque } : {}) },
      }),
    'Oferta elegida',
  );
</script>

<section>
  <h2>Ofertas de proveedores</h2>
  {#if ofertas.length}
    <div class="tabla-ancha">
      <table>
        <thead>
          <tr><th>Proveedor</th><th class="num">Sin IVA</th><th>Plazo</th><th>Garantía</th></tr>
        </thead>
        <tbody>
          {#each ofertas as x (x.id)}
            {@const caducada = !!x.valida_hasta && x.valida_hasta < hoy}
            <tr class:vieja={x.estado === 'sustituida' || x.estado === 'no_recibida'}>
              <td>
                {x.proveedor}
                <span class="chapa {ESTADOS_OFERTA[x.estado].tono}">{ESTADOS_OFERTA[x.estado].nombre}</span>
                {#if x.estado === 'pedida' && x.limite}
                  <span class="sub" class:alerta={x.limite < hoy}>
                    {x.limite < hoy ? 'Tenía que llegar' : 'Tiene'} hasta el {fecha(x.limite)}
                  </span>
                {:else if x.estado === 'recibida' && x.valida_hasta}
                  <span class="sub" class:alerta={caducada}>
                    {caducada ? 'Caducó' : 'Vale hasta'} el {fecha(x.valida_hasta)}
                  </span>
                {/if}
                {#if x.excluye}<span class="sub">No incluye: {x.excluye}</span>{/if}
                {#if x.motivo}<span class="sub">Elegida porque: {x.motivo}</span>{/if}
                {#if puede && ['pedida', 'recibida'].includes(x.estado)}
                  <span class="fila">
                    <button class="btn" type="button" onclick={() => abrir('apuntar', x)}>
                      {x.estado === 'pedida' ? 'Apuntar' : 'La ha cambiado'}
                    </button>
                    {#if x.estado === 'recibida' && !caducada}
                      <button class="btn primario" type="button" onclick={() => abrir('elegir', x)}>Elegir</button>
                    {/if}
                  </span>
                {/if}
              </td>
              <td class="num">{x.importe === null ? '—' : euros(x.importe)}</td>
              <td>{x.plazo_dias === null ? '—' : x.plazo_dias === 1 ? '1 día' : `${x.plazo_dias} días`}</td>
              <td>
                {x.garantia_meses === null ? '—' : x.garantia_meses === 1 ? '1 mes' : `${x.garantia_meses} meses`}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
  {#if puede && !abierto}
    <button class="btn" type="button" onclick={() => (abierto = 'pedir')}>
      {ofertas.length ? 'Pedir a otro' : 'Pedir ofertas'}
    </button>
  {/if}

  {#if abierto === 'pedir'}
    <form class="formulario" onsubmit={pedir}>
      <label>Qué se pide <textarea required maxlength="2000" bind:value={pide}></textarea></label>
      <fieldset>
        <legend>A quién (solo salen los homologados)</legend>
        {#await lista then l}
          {#each (l ?? []).filter((p) => p.activo && p.homologacion_vigente && !conOferta.includes(p.id)) as p (p.id)}
            <label class="opcion"><input type="checkbox" value={p.id} bind:group={proveedores} />{p.nombre}</label>
          {:else}
            <p class="muted">No queda ningún proveedor homologado a quien pedirle.</p>
          {/each}
        {/await}
      </fieldset>
      <label>Hasta cuándo pueden contestar <CampoFecha bind:value={limite} min={hoy} /></label>
      <p class="muted">Aquí queda apuntado. El mensaje se lo mandas tú al proveedor.</p>
      {@render botones('Guardar', !proveedores.length)}
    </form>
  {:else if abierto === 'apuntar' && cual}
    <form class="formulario" onsubmit={apuntar}>
      <h3>Oferta de {cual.proveedor}</h3>
      <div class="rejilla">
        <label>Importe sin IVA (€) <input required type="number" min="0" step="0.01" bind:value={importe} /></label>
        <label>Plazo (días) <input type="number" min="0" max="1000" step="1" bind:value={plazo_dias} /></label>
        <label>Garantía (meses) <input type="number" min="0" max="240" step="1" bind:value={garantia_meses} /></label>
        <label>Vale hasta <CampoFecha bind:value={valida_hasta} /></label>
        <label>Su número <input maxlength="80" bind:value={referencia} /></label>
        <label>Qué no incluye <input maxlength="1000" bind:value={excluye} /></label>
      </div>
      {@render botones('Guardar')}
      {#if cual.estado === 'pedida'}
        <button class="btn sutil" type="button" disabled={form.ocupado} onclick={noLlega}>No ha contestado</button>
      {/if}
    </form>
  {:else if abierto === 'elegir' && cual}
    <form class="formulario" onsubmit={elegir}>
      <h3>Encargarlo a {cual.proveedor} por {euros(cual.importe)}</h3>
      {#if o.ejecucion === 'interna'}
        <label>
          Por qué se encarga fuera <SelectorMaestro lista="motivos_externalizacion" required bind:valor={porque} />
        </label>
      {/if}
      {#if pideMotivo(cual, ofertas)}
        <label>Por qué se elige esta <input required maxlength="300" bind:value={motivo} /></label>
      {/if}
      {@render botones('Elegir')}
    </form>
  {/if}
</section>

{#snippet botones(texto: string, parado = false)}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado || parado}>{texto}</button>
    <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Cancelar</button>
  </div>
{/snippet}

<style>
  form {
    display: grid;
    gap: 12px;
    margin-top: 12px;
  }
  .sub {
    display: block;
    color: var(--muted);
    font-size: 13px;
  }
  .sub.alerta {
    color: var(--danger);
  }
  .vieja {
    color: var(--muted);
  }
  td .fila {
    margin-top: 6px;
  }
  form label:not(.opcion) {
    display: grid;
    gap: 4px;
  }
  fieldset {
    border: 0;
    padding: 0;
    margin: 0;
    display: grid;
    gap: 6px;
  }
  .opcion {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  h3 {
    margin: 0;
  }
</style>
