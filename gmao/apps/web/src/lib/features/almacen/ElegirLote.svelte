<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { fecha, numero } from '#lib/ui/formato.ts';

  /** De qué lote o pieza sale algo de un almacén. Primero, el que antes caduca. `usar`: los que no valen no se eligen. */
  let {
    repuestoId,
    almacenId,
    usar = false,
    lote_id = $bindable(),
  }: { repuestoId: number; almacenId: number; usar?: boolean; lote_id: number | null } = $props();
  const datos = $derived(api('GET', '/api/almacen/repuestos/{id}/lotes', { params: { id: repuestoId } }));
</script>

{#await datos then d}
  {@const hay = d.lotes.flatMap((l) => {
    const n = l.por_almacen.find((a) => a.almacen_id === almacenId)?.cantidad ?? 0;
    return n > 0 ? [{ ...l, n }] : [];
  })}
  {@const sueltas = d.sueltas.find((a) => a.almacen_id === almacenId)?.cantidad ?? 0}
  {#if d.control !== 'no'}
    <label class="campo">
      <span><Icono nombre="hash" tamano={16} />{d.control === 'serie' ? 'Número de serie' : 'Lote'}</span>
      <select required={!sueltas} bind:value={lote_id}>
        <option value={null}>{sueltas ? `Sin apuntar (${numero(sueltas)})` : 'Elige…'}</option>
        {#each hay as l (l.id)}
          <option value={l.id} disabled={usar && l.no_usar !== null}>
            {l.codigo}{d.control === 'lote' ? ` (${numero(l.n)})` : ''}{l.no_usar
              ? ` · ${l.no_usar}`
              : l.caduca
                ? ` · caduca el ${fecha(l.caduca)}`
                : ''}
          </option>
        {/each}
      </select>
    </label>
  {/if}
{/await}
