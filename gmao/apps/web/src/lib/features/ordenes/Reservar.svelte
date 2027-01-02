<script lang="ts">
  import { cantidadDe } from '#lib/ui/valores-campo.ts';
  import { api, type Esquema, mensajeDeError } from '#lib/api/client.ts';
  import PedirProtegido from '#lib/features/almacen/PedirProtegido.svelte';
  import SelectorRepuesto from '#lib/features/almacen/SelectorRepuesto.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Reservar un repuesto del almacén para la orden: deja de estar disponible para otras órdenes. */
  let {
    ordenId,
    reservas,
    alCambiar,
  }: { ordenId: number; reservas: { repuesto_id: number; cantidad: number }[]; alCambiar: () => void } = $props();
  let repuestos = $state.raw<Esquema<'Repuesto'>[]>([]);
  void api('GET', '/api/almacen/repuestos')
    .then((l) => (repuestos = l))
    .catch(() => undefined);
  let repuesto = $state(0);
  let cantidad = $state(1);
  /** Lo último que no se ha podido reservar: si es por estar protegido, se ofrece pedir permiso. */
  let fallo = $state.raw<{ repuesto: number; cantidad: number } | null>(null);

  async function reservar() {
    const params = { id: ordenId };
    const repuesto_id = repuesto;
    const antes = reservas.find((r) => r.repuesto_id === repuesto_id)?.cantidad;
    const recargar = alCambiar;
    fallo = null;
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
      repuesto = 0;
      recargar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
      fallo = { repuesto: repuesto_id, cantidad };
    }
  }
</script>

<div class="fila">
  <label class="campo">
    <span>Repuesto</span>
    <SelectorRepuesto
      bind:valor={repuesto}
      bind:lista={repuestos}
      vacio="Reservar un repuesto…"
      texto={(r) => `${r.codigo} · ${r.descripcion} (disponibles ${r.existencias - r.reservado})`}
    />
  </label>
  <label class="campo">
    <span>Cantidad</span>
    <input
      type="number"
      {...cantidadDe(repuestos.find((r) => r.id === repuesto)?.unidad)}
      max="100000"
      bind:value={cantidad}
    />
  </label>
  <button class="btn primario" type="button" disabled={!repuesto || !(cantidad > 0)} onclick={reservar}>
    Reservar
  </button>
</div>
{#if fallo}
  {#key fallo}<PedirProtegido repuestoId={fallo.repuesto} {ordenId} sacar={fallo.cantidad} />{/key}
{/if}
