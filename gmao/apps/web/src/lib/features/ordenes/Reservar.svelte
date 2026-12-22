<script lang="ts">
  import { cantidadDe } from '#lib/ui/valores-campo.ts';
  import { api, type Esquema, mensajeDeError } from '#lib/api/client.ts';
  import SelectorRepuesto from '#lib/features/almacen/SelectorRepuesto.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Reservar un repuesto del almacén para la orden: deja de estar disponible para otras órdenes. */
  let { ordenId, alCambiar }: { ordenId: number; alCambiar: () => void } = $props();
  let repuestos = $state.raw<Esquema<'Repuesto'>[]>([]);
  void api('GET', '/api/almacen/repuestos')
    .then((l) => (repuestos = l))
    .catch(() => undefined);
  let repuesto = $state(0);
  let cantidad = $state(1);

  async function reservar() {
    try {
      await api('POST', '/api/ordenes/{id}/reservas', {
        params: { id: ordenId },
        body: { repuesto_id: repuesto, cantidad },
      });
      avisos.ok('Reservado');
      repuesto = 0;
      alCambiar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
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
