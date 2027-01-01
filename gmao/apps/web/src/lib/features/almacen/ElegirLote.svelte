<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { fecha, numero } from '#lib/ui/formato.ts';
  import { enAlmacen, queCaducaAntes } from './lotes.ts';

  /**
   * De qué lote o pieza sale algo de un almacén. Primero, el que antes caduca. Con `usar`, ese viene ya elegido, los que
   * no valen no se eligen y, para coger otro, hay que decir por qué.
   */
  let {
    repuestoId,
    almacenId,
    usar = false,
    lote_id = $bindable(),
    motivo = $bindable(''),
  }: { repuestoId: number; almacenId: number; usar?: boolean; lote_id: number | null; motivo?: string } = $props();
  const datos = $derived(api('GET', '/api/almacen/repuestos/{id}/lotes', { params: { id: repuestoId } }));
  $effect(() => {
    const almacen = almacenId;
    if (!usar) return;
    datos.then(
      (d) => {
        if (lote_id !== null || almacen !== almacenId || d.sueltas.some((a) => a.almacen_id === almacen)) return;
        lote_id = enAlmacen(d, almacen).find((l) => l.no_usar === null)?.id ?? null;
      },
      () => undefined,
    );
  });
</script>

{#await datos then d}
  {@const hay = enAlmacen(d, almacenId)}
  {@const sueltas = d.sueltas.find((a) => a.almacen_id === almacenId)?.cantidad ?? 0}
  {@const antes = usar ? queCaducaAntes(hay, lote_id) : null}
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
    {#if antes}
      <label class="campo">
        <span>{antes.codigo} caduca antes. ¿Por qué no se usa ese?</span>
        <input required maxlength="200" bind:value={motivo} />
      </label>
    {/if}
  {/if}
{/await}
