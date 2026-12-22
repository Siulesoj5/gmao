<script lang="ts">
  import { api, mensajeDeError } from '#lib/api/client.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Reservar un repuesto del almacén para la orden: deja de estar disponible para otras órdenes. */
  let {
    ordenId,
    reservas,
    alCambiar,
  }: { ordenId: number; reservas: { repuesto_id: number; cantidad: number }[]; alCambiar: () => void } = $props();
  const repuestos = api('GET', '/api/almacen/repuestos').then((l) => l.filter((r) => r.activo));
  let repuesto = $state('');
  let cantidad = $state(1);

  async function reservar() {
    const params = { id: ordenId };
    const repuesto_id = Number(repuesto);
    const antes = reservas.find((r) => r.repuesto_id === repuesto_id)?.cantidad;
    const recargar = alCambiar;
    try {
      await api('POST', '/api/ordenes/{id}/reservas', { params, body: { repuesto_id, cantidad } });
      avisos.hecho(
        'Reservado',
        () =>
          antes
            ? api('POST', '/api/ordenes/{id}/reservas', { params, body: { repuesto_id, cantidad: antes } })
            : api('DELETE', '/api/ordenes/{id}/reservas/{repuesto}', { params: { ...params, repuesto: repuesto_id } }),
        recargar,
      );
      repuesto = '';
      recargar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
</script>

<div class="fila">
  <select bind:value={repuesto} aria-label="Repuesto">
    <option value="">Reservar un repuesto…</option>
    {#await repuestos then lista}
      {#each lista as r (r.id)}
        <option value={String(r.id)}>{r.codigo} · {r.descripcion} (disponibles {r.existencias - r.reservado})</option>
      {/each}
    {/await}
  </select>
  <input type="number" min="0.001" step="any" aria-label="Cantidad" bind:value={cantidad} />
  <button class="btn" type="button" disabled={!repuesto || !(cantidad > 0)} onclick={reservar}>Reservar</button>
</div>
