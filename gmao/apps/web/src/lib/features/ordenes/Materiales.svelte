<script lang="ts">
  import { resolve } from '$app/paths';
  import PedirProtegido from '#lib/features/almacen/PedirProtegido.svelte';
  import ElegirLote from '#lib/features/almacen/ElegirLote.svelte';
  import { cantidadDe } from '#lib/ui/valores-campo.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { api } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Repuestos de una orden: lo que se ha sacado del almacén (neto de devoluciones) y, mientras la orden está abierta,
   * sacar más o devolver lo que sobra. Primero se ofrecen los repuestos de la propia máquina.
   */
  let {
    ordenId,
    activoId,
    materiales,
    puedeMover,
    alCambiar,
  }: {
    ordenId: number;
    activoId: number;
    materiales: {
      repuesto_id: number;
      codigo: string;
      descripcion: string;
      unidad: string;
      almacen_id: number;
      almacen: string;
      cantidad: number;
      coste: number;
      lote_id: number | null;
      lote: string | null;
    }[];
    puedeMover: boolean;
    alCambiar: () => void;
  } = $props();

  let abierto = $state<'sacar' | 'devolver' | null>(null);
  let repuesto_id = $state(0);
  let almacen_id = $state(0);
  let cantidad = $state<number | null>(1);
  let lote_id = $state<number | null>(null);
  let motivo_lote = $state('');
  const form = new EstadoForm();
  const datos = $derived(
    abierto === 'sacar'
      ? Promise.all([
          api('GET', '/api/almacen/repuestos', { query: { activo_id: activoId } }),
          api('GET', '/api/almacen/repuestos'),
          api('GET', '/api/almacen/almacenes'),
        ])
      : Promise.resolve(null),
  );

  function abrir(que: 'sacar' | 'devolver') {
    abierto = abierto === que ? null : que;
    repuesto_id = 0;
    almacen_id = 0;
    cantidad = 1;
    [lote_id, motivo_lote] = [null, ''];
  }

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    const devolver = abierto === 'devolver';
    void form.run(async () => {
      await api('POST', '/api/ordenes/{id}/materiales', {
        params: { id: ordenId },
        body: {
          repuesto_id,
          almacen_id,
          cantidad: cantidad ?? 0,
          lote_id,
          ...(devolver ? { devolver: true } : { motivo_lote }),
        },
      });
      avisos.ok(devolver ? 'Devuelto al almacén' : 'Sacado del almacén');
      abierto = null;
      alCambiar();
    });
  }
  const total = $derived(materiales.reduce((s, m) => s + m.coste, 0));
</script>

<h2>Repuestos del almacén</h2>
<table>
  <thead>
    <tr><th>Repuesto</th><th>Almacén</th><th class="num">Cantidad</th><th class="num">Coste</th></tr>
  </thead>
  <tbody>
    {#each materiales as m (`${m.repuesto_id}-${m.almacen_id}-${m.lote_id}`)}
      <tr>
        <td>{m.codigo} · {m.descripcion}{m.lote ? ` · ${m.lote}` : ''}</td>
        <td>{m.almacen}</td>
        <td class="num">{numero(m.cantidad)} {m.unidad}</td>
        <td class="num">{euros(m.coste)}</td>
      </tr>
    {:else}
      <tr><td colspan="4" class="muted">No se ha sacado ningún repuesto.</td></tr>
    {/each}
  </tbody>
  {#if materiales.length}
    <tfoot><tr><td colspan="3">Total</td><td class="num">{euros(total)}</td></tr></tfoot>
  {/if}
</table>

{#if puedeMover}
  <p class="fila">
    <button class="btn" type="button" onclick={() => abrir('sacar')}>Sacar del almacén</button>
    {#if materiales.some((m) => m.cantidad > 0)}
      <button class="btn sutil" type="button" onclick={() => abrir('devolver')}>Devolver lo que sobra</button>
    {/if}
    <a class="btn sutil" href="{resolve('/almacen/reparaciones')}?orden={ordenId}">
      La pieza quitada se puede arreglar
    </a>
  </p>
  {#if abierto === 'sacar'}
    {#await datos then d}
      {#if d}
        {@const [deLaMaquina, todos, almacenes] = d}
        {@const elegido = todos.find((r) => r.id === repuesto_id)}
        <form class="formulario" onsubmit={enviar}>
          <div class="rejilla">
            <label class="campo">
              <span><Icono nombre="package" tamano={16} />Repuesto</span>
              <select required bind:value={repuesto_id} onchange={() => (lote_id = null)}>
                <option value={0} disabled>Elige…</option>
                {#if deLaMaquina.length}
                  <optgroup label="De esta máquina">
                    {#each deLaMaquina.filter((r) => r.activo) as r (r.id)}
                      <option value={r.id}>{r.codigo} · {r.descripcion} ({numero(r.existencias)} {r.unidad})</option>
                    {/each}
                  </optgroup>
                {/if}
                <optgroup label="Todos">
                  {#each todos.filter((r) => r.activo && !deLaMaquina.some((x) => x.id === r.id)) as r (r.id)}
                    <option value={r.id}>{r.codigo} · {r.descripcion} ({numero(r.existencias)} {r.unidad})</option>
                  {/each}
                </optgroup>
              </select>
            </label>
            <label class="campo">
              <span><Icono nombre="warehouse" tamano={16} />Almacén</span>
              <select required bind:value={almacen_id} onchange={() => (lote_id = null)}>
                <option value={0} disabled>Elige…</option>
                {#each almacenes.filter((a) => a.activo) as a (a.id)}<option value={a.id}>{a.nombre}</option>{/each}
              </select>
            </label>
            {#if elegido && elegido.control !== 'no' && almacen_id}
              <ElegirLote repuestoId={repuesto_id} almacenId={almacen_id} usar bind:lote_id bind:motivo={motivo_lote} />
            {/if}
            <label class="campo">
              <span><Icono nombre="boxes" tamano={16} />Cantidad{elegido ? ` (${elegido.unidad})` : ''}</span>
              <input
                placeholder="Obligatorio"
                type="number"
                {...cantidadDe(elegido?.unidad)}
                max={elegido?.existencias}
                required
                bind:value={cantidad}
              />
            </label>
          </div>
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
          {#if form.error && repuesto_id}
            {#key `${repuesto_id}-${cantidad}`}
              <PedirProtegido repuestoId={repuesto_id} {ordenId} sacar={cantidad ?? 1} />
            {/key}
          {/if}
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado || !repuesto_id || !almacen_id}>Sacar</button>
            <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Cancelar</button>
          </div>
        </form>
      {/if}
    {/await}
  {:else if abierto === 'devolver'}
    {@const elegido = materiales.find(
      (m) => m.repuesto_id === repuesto_id && m.almacen_id === almacen_id && m.lote_id === lote_id,
    )}
    <form class="formulario" onsubmit={enviar}>
      <div class="rejilla">
        <label class="campo">
          <span><Icono nombre="package" tamano={16} />Repuesto</span>
          <select
            required
            value={`${repuesto_id}-${almacen_id}-${lote_id ?? 0}`}
            onchange={(e) => {
              const [r, a, l] = e.currentTarget.value.split('-').map(Number);
              repuesto_id = r ?? 0;
              almacen_id = a ?? 0;
              lote_id = l || null;
            }}
          >
            <option value="0-0-0" disabled>Elige…</option>
            {#each materiales.filter((m) => m.cantidad > 0) as m (`${m.repuesto_id}-${m.almacen_id}-${m.lote_id}`)}
              <option value={`${m.repuesto_id}-${m.almacen_id}-${m.lote_id ?? 0}`}>
                {m.codigo} · {m.descripcion}{m.lote ? ` · ${m.lote}` : ''} ({m.almacen})
              </option>
            {/each}
          </select>
        </label>
        <label class="campo">
          <span><Icono nombre="boxes" tamano={16} />Cantidad que vuelve</span>
          <input
            placeholder="Obligatorio"
            type="number"
            {...cantidadDe(elegido?.unidad)}
            max={elegido?.cantidad}
            required
            bind:value={cantidad}
          />
        </label>
      </div>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado || !repuesto_id}>Devolver</button>
        <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Cancelar</button>
      </div>
    </form>
  {/if}
{/if}
