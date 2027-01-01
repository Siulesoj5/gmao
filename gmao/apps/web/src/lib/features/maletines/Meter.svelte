<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import ElegirLote from '#lib/features/almacen/ElegirLote.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import type { Ficha } from './vista.ts';

  /** Meter algo que falta, sacándolo del almacén. */
  let {
    id,
    linea,
    alGuardar,
    alCancelar,
  }: { id: number; linea: Ficha['lineas'][number]; alGuardar: () => void; alCancelar: () => void } = $props();
  let almacen_id = $state<number | null>(null);
  let lote_id = $state<number | null>(null);
  let motivo_lote = $state('');
  // svelte-ignore state_referenced_locally
  let cantidad = $state<number | null>(linea.falta);
  // svelte-ignore state_referenced_locally
  const donde =
    linea.repuesto_id === null
      ? null
      : api('GET', '/api/almacen/repuestos/{id}', { params: { id: linea.repuesto_id } }).then((r) => {
          const hay = r.por_almacen.filter((a) => a.cantidad > 0);
          almacen_id = hay[0]?.almacen_id ?? null;
          return hay;
        });
  const form = new EstadoForm();
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/maletines/{id}/meter', {
        params: { id },
        body: {
          linea_id: linea.id,
          ...(linea.repuesto_id === null
            ? {}
            : { almacen_id, lote_id, motivo_lote, cantidad: cantidad ?? linea.falta }),
        },
      });
      avisos.ok('Está en el maletín');
      alGuardar();
    });
  }
</script>

<form class="formulario" onsubmit={guardar}>
  {#if donde}
    {#await donde then ds}
      {#if ds.length}
        <label class="campo">
          De qué almacén sale
          <select required bind:value={almacen_id} onchange={() => (lote_id = null)}>
            {#each ds as d (d.almacen_id)}
              <option value={d.almacen_id}>{d.almacen} ({numero(d.cantidad)} {linea.unidad})</option>
            {/each}
          </select>
        </label>
        {#if almacen_id}<ElegirLote
            repuestoId={linea.repuesto_id!}
            almacenId={almacen_id}
            usar
            bind:lote_id
            bind:motivo={motivo_lote}
          />{/if}
        <label class="campo">
          Cuántos <input type="number" required min="0.001" step="any" max={linea.falta} bind:value={cantidad} />
        </label>
      {:else}<p class="error">No queda ninguno en el almacén.</p>{/if}
    {/await}
  {/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Meterlo</button>
    <button class="btn" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>

<style>
  form {
    width: 100%;
    max-width: 420px;
  }
  .fila {
    display: flex;
    gap: 8px;
  }
</style>
