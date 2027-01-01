<script lang="ts">
  import { untrack } from 'svelte';
  import { api, type Esquema } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import PaginaFormulario from '#lib/ui/PaginaFormulario.svelte';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { cantidadDe } from '#lib/ui/valores-campo.ts';
  import ElegirLote from './ElegirLote.svelte';
  import SelectorRepuesto from './SelectorRepuesto.svelte';

  /** Apuntar una pieza que se puede arreglar: una que se ha quitado de una máquina o una que estaba en el almacén. */
  let {
    repuestos,
    almacenes,
    repuesto = 0,
    orden = null,
    gestiona,
    alGuardar,
    alCancelar,
  }: {
    repuestos: Esquema<'Repuesto'>[];
    almacenes: { id: number; nombre: string; activo: number }[];
    repuesto?: number;
    orden?: number | null;
    gestiona: boolean;
    alGuardar: () => void;
    alCancelar: () => void;
  } = $props();
  let catalogo = $state.raw(untrack(() => repuestos));
  let repuesto_id = $state(untrack(() => repuesto));
  let cantidad = $state<number | null>(1);
  let que_le_pasa = $state('');
  let almacen_id = $state(0);
  let lote_id = $state<number | null>(null);
  const elegido = $derived(catalogo.find((r) => r.id === repuesto_id));
  const form = new EstadoForm();

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/almacen/reparaciones', {
        body: {
          ...{ repuesto_id, cantidad: cantidad ?? 0, que_le_pasa: que_le_pasa.trim(), orden_id: orden },
          ...(almacen_id ? { almacen_id, lote_id } : {}),
        },
      });
      avisos.ok('Apuntada para arreglar');
      alGuardar();
    });
  }
</script>

<PaginaFormulario
  icono="wrench"
  seccion="Piezas por arreglar"
  titulo="Pieza que se puede arreglar"
  accion="Guardar"
  ocupado={form.ocupado}
  error={form.error}
  onsubmit={enviar}
  {alCancelar}
>
  <label class="campo">
    <span><Icono nombre="package" tamano={16} />Qué pieza es</span>
    <SelectorRepuesto bind:valor={repuesto_id} bind:lista={catalogo} />
  </label>
  <label class="campo">
    <span><Icono nombre="boxes" tamano={16} />Cuántas{elegido ? ` (${elegido.unidad})` : ''}</span>
    <input type="number" {...cantidadDe(elegido?.unidad)} required bind:value={cantidad} />
  </label>
  <label class="campo">
    <span><Icono nombre="file-text" tamano={16} />Qué le pasa</span>
    <input required maxlength="500" placeholder="Quemado, con holgura, pierde aceite…" bind:value={que_le_pasa} />
  </label>
  {#if orden}
    <p class="muted">Se ha quitado en la orden de trabajo {orden}.</p>
  {:else if gestiona}
    <label class="campo">
      <span><Icono nombre="warehouse" tamano={16} />De dónde sale</span>
      <select bind:value={almacen_id} onchange={() => (lote_id = null)}>
        <option value={0}>De una máquina: no está en el almacén</option>
        {#each almacenes.filter((a) => a.activo) as a (a.id)}<option value={a.id}>Del almacén {a.nombre}</option>{/each}
      </select>
    </label>
    {#if almacen_id && elegido && elegido.control !== 'no'}
      <ElegirLote repuestoId={repuesto_id} almacenId={almacen_id} bind:lote_id />
    {/if}
  {/if}
</PaginaFormulario>
