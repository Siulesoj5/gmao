<script lang="ts">
  import { cantidadDe } from '#lib/ui/valores-campo.ts';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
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
  const unidadDe = (id: number) => catalogo.find((r) => r.id === id)?.unidad;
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

<PaginaFormulario
  icono="shopping-cart"
  seccion="Repuestos"
  titulo="Nuevo pedido"
  accion="Crear el pedido"
  ocupado={form.ocupado}
  error={form.error}
  onsubmit={enviar}
  {alCancelar}
>
  <h2 class="doc-seccion"><Icono nombre="package" tamano={17} />Qué se pide</h2>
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
          <td class="num">
            <input
              aria-label="Cantidad"
              placeholder="Cantidad"
              type="number"
              {...cantidadDe(unidadDe(l.repuesto_id))}
              max="1000000"
              bind:value={l.cantidad}
            />
          </td>
          <td class="num">
            <input
              aria-label="Precio"
              type="number"
              max="1000000"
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
  <div class="fila pie">
    <button
      class="btn"
      type="button"
      onclick={() => (lineas = [...lineas, { repuesto_id: 0, cantidad: null, precio: null }])}
    >
      Añadir línea
    </button>
    <span class="muted">Total: {euros(total)}</span>
  </div>
  {#snippet lado()}
    <h2 class="doc-seccion"><Icono nombre="truck" tamano={17} />A quién</h2>
    <div class="hoja-campos">
      <label class="campo">
        <span><Icono nombre="truck" tamano={16} />Proveedor</span>
        <SelectorProveedor required bind:valor={proveedor_id} />
      </label>
      <label class="campo">
        <span><Icono nombre="hash" tamano={16} />Referencia</span><input
          placeholder="Añadir"
          maxlength="60"
          bind:value={referencia}
        /><small class="muted">El número de pedido.</small>
      </label>
      <label class="campo">
        <span><Icono nombre="calendar" tamano={16} />Fecha prevista</span><CampoFecha
          bind:value={fecha_prevista}
        /><small class="muted"> Vacía: la del plazo pactado con el proveedor. </small>
      </label>
    </div>
    <h2 class="doc-seccion"><Icono nombre="file-text" tamano={17} />Notas</h2>
    <textarea aria-label="Notas" placeholder="Condiciones, dónde entregar…" rows="3" bind:value={notas}></textarea>
  {/snippet}
</PaginaFormulario>

<style>
  td input {
    width: 110px;
  }
  .pie {
    margin-top: 12px;
  }
  td:first-child {
    width: 55%;
  }
  td :global(select) {
    width: 100%;
  }
  /* En el móvil, cada línea en dos filas: el repuesto arriba y las cifras debajo. */
  @media (max-width: 720px) {
    thead {
      display: none;
    }
    table,
    tbody {
      display: block;
    }
    tr {
      display: grid;
      grid-template-columns: 1fr 1fr auto;
      gap: 8px;
      padding: 10px;
    }
    tr + tr {
      border-top: 1px solid var(--border);
    }
    td {
      padding: 0;
      border: 0;
    }
    td:first-child {
      grid-column: 1 / -1;
      width: auto;
    }
    td input {
      width: 100%;
    }
  }
</style>
