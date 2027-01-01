<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, mensajeDeError } from '#lib/api/client.ts';
  import { ESTADOS } from '#lib/features/ordenes/etiquetas.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Lo que ha costado una no conformidad: las órdenes que se hicieron para arreglarla y los gastos que trajo. */
  let { id, activo_id }: { id: number; activo_id: number | null } = $props();
  const params = $derived({ id });
  let version = $state(0);
  const coste = $derived.by(() => {
    void version;
    return api('GET', '/api/no-conformidades/{id}/coste', { params });
  });
  let abierto = $state<'orden' | 'gasto' | null>(null);
  let orden = $state<number | null>(null);
  const vacio = () => ({
    ...{ clase: 'gasto' as 'gasto' | 'recuperacion', partida: 'externo' as 'externo' | 'materiales' },
    ...{ concepto: '', importe: null as number | null, fecha: fechaLocal(), documento: '' },
  });
  let g = $state(vacio());
  const form = new EstadoForm();
  const hecho = (texto: string) => {
    avisos.ok(texto);
    [abierto, orden, g] = [null, null, vacio()];
    version++;
  };
  const ponerOrden = (e: SubmitEvent) => {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/no-conformidades/{id}/ordenes', { params, body: { orden_id: orden! } });
      hecho('Orden apuntada');
    });
  };
  const quitar = async (o: number) => {
    try {
      await api('DELETE', '/api/no-conformidades/{id}/ordenes/{orden}', { params: { id, orden: o } });
      hecho('Quitada');
    } catch (err) {
      avisos.error(mensajeDeError(err));
    }
  };
  const ponerGasto = (e: SubmitEvent) => {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/costes/cargos', {
        body: {
          ...{ ...g, concepto: g.concepto.trim(), documento: g.documento.trim(), importe: g.importe! },
          ...{ activo_id, no_conformidad_id: id },
        },
      });
      hecho('Gasto apuntado');
    });
  };
  const abrir = (que: typeof abierto) => ([abierto, form.error] = [que, '']);
</script>

<h2>Lo que ha costado</h2>
<Cargando promesa={coste}>
  {#snippet children(d)}
    {#if d.gastado}
      <p>
        <strong>{euros(d.gastado)}</strong>{d.recuperado ? `, y han vuelto ${euros(d.recuperado)}` : ''}.
      </p>
    {/if}
    {#if d.ordenes.length || d.gastos.length}
      <ul>
        {#each d.ordenes as o (o.id)}
          <li>
            <a href={resolve('/ordenes/[id]', { id: String(o.id) })}>Orden {o.id}</a>
            <span>{o.titulo}</span>
            <span class="muted">{ESTADOS[o.estado as keyof typeof ESTADOS]}</span>
            {#if o.importe !== null}<span class="importe">{euros(o.importe)}</span>{/if}
            {#if o.apuntada && d.puede_ordenes}
              <button class="btn sutil" type="button" aria-label="Quitar la orden {o.id}" onclick={() => quitar(o.id)}>
                Quitar
              </button>
            {/if}
          </li>
        {/each}
        {#each d.gastos as x (x.id)}
          <li>
            <span>{x.concepto}</span>
            <span class="muted">{fecha(x.fecha)}{x.estimado ? ', estimado' : ''}</span>
            <span class="importe">{x.clase === 'recuperacion' ? '−' : ''}{euros(x.importe)}</span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="muted">Nada apuntado. Las órdenes que se pidan desde aquí se apuntan solas.</p>
    {/if}
    {#if abierto === 'orden'}
      <form onsubmit={ponerOrden}>
        <label>Número de la orden <input type="number" min="1" step="1" required bind:value={orden} /></label>
        {@render pie()}
      </form>
    {:else if abierto === 'gasto'}
      <form onsubmit={ponerGasto}>
        <label>
          Qué es
          <select bind:value={g.clase}>
            <option value="gasto">Un gasto</option>
            <option value="recuperacion">Dinero que vuelve</option>
          </select>
        </label>
        <label>
          En qué
          <select bind:value={g.partida}>
            <option value="externo">Servicios de otra empresa</option>
            <option value="materiales">Materiales</option>
          </select>
        </label>
        <label>
          Por qué <input required maxlength="200" placeholder="Repetir las piezas" bind:value={g.concepto} />
        </label>
        <label>Importe (€) <input type="number" min="0.01" step="0.01" required bind:value={g.importe} /></label>
        <label>Fecha <CampoFecha required bind:value={g.fecha} /></label>
        <label>Número de la factura <input maxlength="80" bind:value={g.documento} /></label>
        {@render pie()}
      </form>
    {:else}
      <div class="fila">
        {#if d.puede_ordenes}
          <button class="btn" type="button" onclick={() => abrir('orden')}>Apuntar una orden</button>
        {/if}
        {#if d.puede_gastos}
          <button class="btn" type="button" onclick={() => abrir('gasto')}>Apuntar un gasto</button>
        {/if}
      </div>
    {/if}
  {/snippet}
</Cargando>

{#snippet pie()}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
    <button class="btn sutil" type="button" onclick={() => abrir(null)}>Cancelar</button>
  </div>
{/snippet}

<style>
  ul {
    list-style: none;
    margin: 0 0 12px;
    padding: 0;
    max-width: 760px;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  .importe {
    margin-left: auto;
    font-variant-numeric: tabular-nums;
  }
  form {
    display: grid;
    gap: 12px;
    max-width: 560px;
    margin: 12px 0;
  }
  label {
    display: grid;
    gap: 4px;
    min-width: 0;
  }
</style>
