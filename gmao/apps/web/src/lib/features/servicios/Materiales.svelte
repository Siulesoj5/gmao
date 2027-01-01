<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { type MaterialProveedor, MOTIVOS, QUE_PASA } from './vista.ts';

  /** Lo que el proveedor trae o se lleva. El material del taller se saca del almacén, no de aquí. */
  let {
    orden,
    materiales,
    puede,
    nuevos,
    alCambiar,
  }: {
    orden: number;
    materiales: MaterialProveedor[];
    puede: boolean;
    nuevos: boolean;
    alCambiar: () => void;
  } = $props();
  const hoy = fechaLocal();
  let abierto = $state<'nuevo' | number | null>(null);
  let que = $state<keyof typeof QUE_PASA>('pone');
  let motivo = $state(QUE_PASA.pone.motivos[0]!);
  let concepto = $state('');
  let cantidad = $state<number | null>(1);
  let unidad = $state('ud');
  let referencia = $state('');
  let lote = $state('');
  let antes = $state('');
  let dia = $state(hoy);
  let como = $state('');
  const form = new EstadoForm();

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      if (typeof abierto === 'number')
        await api('POST', '/api/ordenes/{id}/materiales-proveedor/{material}/vuelta', {
          params: { id: orden, material: abierto },
          body: { dia, como: como.trim() },
        });
      else
        await api('POST', '/api/ordenes/{id}/materiales-proveedor', {
          params: { id: orden },
          body: {
            ...{ que, motivo, concepto: concepto.trim(), cantidad: cantidad ?? 0, unidad },
            ...{ referencia: referencia.trim(), lote: lote.trim(), antes_de: antes || null },
          },
        });
      avisos.ok('Guardado');
      alCambiar();
    });
  }
</script>

<section>
  <h2>Lo que trae y se lleva el proveedor</h2>
  {#if materiales.length}
    <ul>
      {#each materiales as x (x.id)}
        {@const q = QUE_PASA[x.que]}
        <li>
          <strong>{x.concepto}</strong>, {numero(x.cantidad, 3)}
          {x.unidad}
          {#if x.vuelto}<span class="chapa bien">Volvió el {fecha(x.vuelto)}</span>
          {:else if q.vuelve}
            <span class="chapa {x.antes_de && x.antes_de < hoy ? 'alerta' : 'aviso'}">
              {x.que === 'deja' ? 'Por recoger' : 'Por volver'}{x.antes_de ? ` antes del ${fecha(x.antes_de)}` : ''}
            </span>
          {/if}
          <span class="muted">
            {[
              q.nombre,
              MOTIVOS[x.motivo as keyof typeof MOTIVOS],
              x.referencia && `ref. ${x.referencia}`,
              x.lote && `lote o serie ${x.lote}`,
              x.como,
            ]
              .filter(Boolean)
              .join(' · ')}
          </span>
          {#if puede && q.vuelve && !x.vuelto && abierto === null}
            <button class="btn" type="button" onclick={() => (abierto = x.id)}>
              {x.que === 'deja' ? 'Lo ha recogido' : 'Ha vuelto'}
            </button>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
  {#if puede && nuevos && abierto === null}
    <button class="btn" type="button" onclick={() => (abierto = 'nuevo')}>Apuntar algo</button>
  {/if}
  {#if abierto !== null}
    <form class="formulario" onsubmit={guardar}>
      {#if abierto === 'nuevo'}
        <label>
          Qué pasa con ello
          <select bind:value={que} onchange={() => (motivo = QUE_PASA[que].motivos[0]!)}>
            {#each Object.entries(QUE_PASA) as [v, q] (v)}<option value={v}>{q.nombre}</option>{/each}
          </select>
        </label>
        {#if QUE_PASA[que].motivos.length > 1}
          <label>
            {que === 'pone' ? 'Quién lo paga' : 'Por qué'}
            <select bind:value={motivo}>
              {#each QUE_PASA[que].motivos as m (m)}<option value={m}>{MOTIVOS[m]}</option>{/each}
            </select>
          </label>
        {/if}
        <label>Qué es <input required maxlength="200" bind:value={concepto} /></label>
        <div class="fila">
          <label>Cantidad <input required type="number" min="0.001" step="0.001" bind:value={cantidad} /></label>
          <label>Unidad <SelectorMaestro lista="unidades" guarda="detalle" bind:valor={unidad} /></label>
        </div>
        <label>Referencia <input maxlength="80" bind:value={referencia} /></label>
        <label>Lote o número de serie <input maxlength="80" bind:value={lote} /></label>
        {#if QUE_PASA[que].vuelve}
          <label>
            {que === 'deja' ? 'Cuándo lo recoge' : 'Cuándo tiene que volver'}
            <CampoFecha required={que === 'se_lleva'} bind:value={antes} />
          </label>
        {/if}
        <p class="muted">Esto no cambia el almacén ni los costes. Los repuestos del taller se sacan como siempre.</p>
      {:else}
        <label>Qué día <CampoFecha required max={hoy} bind:value={dia} /></label>
        <label>
          Cómo ha vuelto <input required maxlength="300" placeholder="Reparado y probado" bind:value={como} />
        </label>
      {/if}
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado}>Guardar</button>
        <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Cancelar</button>
      </div>
    </form>
  {/if}
</section>

<style>
  form {
    display: grid;
    gap: 12px;
    margin-top: 12px;
  }
  form label {
    display: grid;
    gap: 4px;
  }
  .fila {
    flex-wrap: wrap;
  }
  ul {
    padding-left: 20px;
  }
  li + li {
    margin-top: 6px;
  }
</style>
