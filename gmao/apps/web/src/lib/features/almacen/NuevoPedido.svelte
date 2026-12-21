<script lang="ts">
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { untrack } from 'svelte';
  import { api, type Esquema } from '#lib/api/client.ts';
  import SelectorProveedor from '#lib/features/proveedores/SelectorProveedor.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import SelectorRepuesto from './SelectorRepuesto.svelte';

  interface Linea {
    repuesto_id: number;
    cantidad: number | null;
    precio: number | null;
  }

  /** Un pedido nuevo a un proveedor, en borrador. Se puede abrir ya relleno con lo que hay que pedir. */
  let {
    repuestos,
    proveedorInicial = 0,
    lineasIniciales = [],
    alCrear,
    alCancelar,
  }: {
    repuestos: Esquema<'Repuesto'>[];
    proveedorInicial?: number;
    lineasIniciales?: Linea[];
    alCrear: (id: number) => void;
    alCancelar: () => void;
  } = $props();

  let proveedor_id = $state(untrack(() => proveedorInicial));
  let referencia = $state('');
  let fecha_prevista = $state('');
  let notas = $state('');
  let lineas = $state<Linea[]>(
    untrack(() => (lineasIniciales.length ? lineasIniciales : [{ repuesto_id: 0, cantidad: null, precio: null }])),
  );
  const form = new EstadoForm();
  // Se copia porque un repuesto que falte se puede añadir desde aquí.
  let catalogo = $state.raw(untrack(() => repuestos));
  const precioDe = (id: number) => catalogo.find((r) => r.id === id)?.precio ?? 0;
  const total = $derived(lineas.reduce((s, l) => s + (l.cantidad ?? 0) * (l.precio ?? precioDe(l.repuesto_id)), 0));

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const { id } = await api('POST', '/api/almacen/pedidos', {
        body: {
          proveedor_id,
          referencia,
          fecha_prevista: fecha_prevista || null,
          notas,
          lineas: lineas
            .filter((l) => l.repuesto_id && l.cantidad)
            .map((l) => ({
              repuesto_id: l.repuesto_id,
              cantidad: l.cantidad!,
              ...(l.precio !== null ? { precio: l.precio } : {}),
            })),
        },
      });
      avisos.ok('Pedido creado en borrador');
      alCrear(id);
    });
  }
</script>

<form class="formulario" onsubmit={enviar}>
  <h2>Nuevo pedido</h2>
  <div class="rejilla">
    <label class="campo">
      <span>Proveedor</span>
      <SelectorProveedor required bind:valor={proveedor_id} />
    </label>
    <label class="campo"><span>Referencia (n.º de pedido)</span><input maxlength="60" bind:value={referencia} /></label>
    <label class="campo">
      <span>Fecha prevista (si no, la del plazo pactado)</span><CampoFecha bind:value={fecha_prevista} />
    </label>
  </div>
  <table>
    <thead><tr><th>Repuesto</th><th class="num">Cantidad</th><th class="num">Precio (€)</th><th></th></tr></thead>
    <tbody>
      {#each lineas as l, i (i)}
        <tr>
          <td>
            <SelectorRepuesto
              bind:valor={l.repuesto_id}
              bind:lista={catalogo}
              quitar={lineas.map((x) => x.repuesto_id)}
            />
          </td>
          <td class="num"><input aria-label="Cantidad" type="number" min="0" step="any" bind:value={l.cantidad} /></td>
          <td class="num">
            <input
              aria-label="Precio"
              type="number"
              min="0"
              step="0.0001"
              placeholder={String(precioDe(l.repuesto_id))}
              bind:value={l.precio}
            />
          </td>
          <td>
            <button class="btn sutil" type="button" onclick={() => (lineas = lineas.filter((_, j) => j !== i))}>
              Quitar
            </button>
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
  <div class="fila">
    <button
      class="btn"
      type="button"
      onclick={() => (lineas = [...lineas, { repuesto_id: 0, cantidad: null, precio: null }])}
    >
      Añadir línea
    </button>
    <span class="muted">Total: {euros(total)}</span>
  </div>
  <label class="campo"><span>Notas</span><textarea bind:value={notas}></textarea></label>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Crear el pedido</button>
    <button class="btn sutil" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>

<style>
  td input {
    width: 110px;
  }
  td :global(select) {
    width: 100%;
  }
</style>
