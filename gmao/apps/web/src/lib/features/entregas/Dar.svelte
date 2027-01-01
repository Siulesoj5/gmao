<script lang="ts">
  import { api, type Esquema } from '#lib/api/client.ts';
  import ElegirLote from '#lib/features/almacen/ElegirLote.svelte';
  import SelectorRepuesto from '#lib/features/almacen/SelectorRepuesto.svelte';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { cantidadDe } from '#lib/ui/valores-campo.ts';
  import { MODOS } from './vista.ts';

  /** Dar algo a una persona: una herramienta o un EPI del almacén, o un aparato de medida. */
  let { persona_id, alGuardar, alCancelar }: { persona_id: number; alGuardar: () => void; alCancelar: () => void } =
    $props();
  let que = $state<'articulo' | 'aparato'>('articulo');
  let modo = $state<keyof typeof MODOS>('suyo');
  let repuesto_id = $state(0);
  let instrumento_id = $state<number | null>(null);
  let almacen_id = $state<number | null>(null);
  let lote_id = $state<number | null>(null);
  let motivo_lote = $state('');
  let cantidad = $state<number | null>(1);
  let vuelve = $state('');
  let estado = $state('');
  let lista = $state.raw<Esquema<'Repuesto'>[]>([]);
  void api('GET', '/api/almacen/repuestos')
    .then((l) => (lista = l))
    .catch(() => undefined);
  const aparatos = api('GET', '/api/instrumentos')
    .then((l) => l.filter((x) => x.aptitud === 'apto' || x.aptitud === 'restringido'))
    .catch(() => []);
  // Lo que se da a las personas, delante; lo demás del catálogo no se ofrece.
  const dables = $derived(lista.filter((r) => r.clase !== 'repuesto' && r.clase !== 'instrumento'));
  const elegido = $derived(lista.find((r) => r.id === repuesto_id));
  const donde = $derived(
    repuesto_id
      ? api('GET', '/api/almacen/repuestos/{id}', { params: { id: repuesto_id } }).then((r) => {
          const hay = r.por_almacen.filter((a) => a.cantidad > 0);
          almacen_id = hay[0]?.almacen_id ?? null;
          lote_id = null;
          return hay;
        })
      : Promise.resolve([]),
  );
  $effect(() => {
    if (elegido?.clase === 'consumible') modo = 'gasto';
  });
  const form = new EstadoForm();

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/entregas', {
        body: {
          ...{ persona_id, modo, estado: estado.trim(), vuelve: modo === 'prestamo' ? vuelve : null },
          ...(que === 'aparato'
            ? { instrumento_id }
            : { repuesto_id: repuesto_id || null, almacen_id, lote_id, motivo_lote, cantidad: cantidad ?? 1 }),
        },
      });
      avisos.ok('Entregado');
      alGuardar();
    });
  }
</script>

<form class="formulario" onsubmit={guardar}>
  {#await aparatos then as}
    {#if as.length}
      <label class="campo">
        Qué le das
        <select
          bind:value={que}
          onchange={() => {
            if (que === 'aparato' && modo === 'gasto') modo = 'prestamo';
          }}
        >
          <option value="articulo">Una herramienta o un EPI del almacén</option>
          <option value="aparato">Un aparato de medida</option>
        </select>
      </label>
    {/if}
    {#if que === 'aparato'}
      <label class="campo">
        Aparato
        <select required bind:value={instrumento_id}>
          <option value={null}>Elige…</option>
          {#each as as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
        </select>
        <small class="muted">Solo salen los que se pueden usar para medir.</small>
      </label>
    {/if}
  {/await}
  {#if que === 'articulo'}
    <label class="campo">
      Herramienta o EPI
      <SelectorRepuesto
        lista={dables}
        texto={(r) => `${r.codigo} · ${r.descripcion}${r.talla ? `, talla ${r.talla}` : ''}`}
        bind:valor={repuesto_id}
      />
    </label>
    {#if repuesto_id}
      {#await donde then ds}
        {#if ds.length}
          <label class="campo">
            De qué almacén sale
            <select required bind:value={almacen_id}>
              {#each ds as d (d.almacen_id)}
                <option value={d.almacen_id}>{d.almacen} ({numero(d.cantidad)} {elegido?.unidad})</option>
              {/each}
            </select>
          </label>
          {#if almacen_id}<ElegirLote
              repuestoId={repuesto_id}
              almacenId={almacen_id}
              usar
              bind:lote_id
              bind:motivo={motivo_lote}
            />{/if}
          <label class="campo">
            Cuántos
            <input type="number" required max="100000" {...cantidadDe(elegido?.unidad ?? 'ud')} bind:value={cantidad} />
          </label>
        {:else}<p class="error">No queda ninguno en el almacén.</p>{/if}
      {/await}
    {/if}
  {/if}
  <label class="campo">
    Cómo se lo das
    <select bind:value={modo}>
      {#each Object.entries(MODOS) as [v, m] (v)}
        {#if v !== 'gasto' || que === 'articulo'}<option value={v}>{m.nombre}</option>{/if}
      {/each}
    </select>
  </label>
  {#if modo === 'prestamo'}
    <label class="campo">Cuándo vuelve <CampoFecha required min={fechaLocal()} bind:value={vuelve} /></label>
  {/if}
  <label class="campo">
    Cómo está al dárselo <input maxlength="200" placeholder="Nuevo, usado, con su funda…" bind:value={estado} />
  </label>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Entregar</button>
    <button class="btn" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>

<style>
  form {
    max-width: 480px;
    margin: 12px 0 24px;
  }
</style>
