<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { euros, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Lo que se pierde en una hora de parada: una cifra, o lo que se gana con cada unidad que no se hace. */
  let { alGuardar, alCancelar }: { alGuardar: () => void; alCancelar: () => void } = $props();
  const maquinas = api('GET', '/api/activos');
  const form = new EstadoForm();
  let activo_id = $state(0);
  let como = $state<'hora' | 'unidad'>('hora');
  let euros_hora = $state<number | null>(null);
  let margen = $state<number | null>(null);
  let unidades = $state<number | null>(null);
  let desde = $state(`${fechaLocal().slice(0, 4)}-01-01`);
  let motivo = $state('');

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const cifra = como === 'hora' ? { euros_hora } : { margen_unidad: margen, unidades_hora: unidades };
      const r = await api('POST', '/api/costes/paradas/tarifas', { body: { activo_id, desde, motivo, ...cifra } });
      avisos.ok(r.aprobada ? 'Guardado' : 'Guardado. Falta que lo apruebe otra persona');
      alGuardar();
    });
  }
</script>

<form class="formulario" onsubmit={guardar}>
  <label class="campo">
    <span>Máquina</span>
    <select required bind:value={activo_id}>
      <option value={0} disabled>Elige una</option>
      {#await maquinas then l}{#each l as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}{/await}
    </select>
  </label>
  <label class="campo">
    <span>Cómo se calcula</span>
    <select bind:value={como}>
      <option value="hora">Una cifra por hora</option>
      <option value="unidad">Por lo que deja de producir</option>
    </select>
  </label>
  {#if como === 'hora'}
    <label class="campo">
      <span>Se pierde en una hora (€)</span>
      <input type="number" required min="0" max="10000000" step="any" bind:value={euros_hora} />
    </label>
  {:else}
    <label class="campo">
      <span>Unidades que hace en una hora</span>
      <input type="number" required min="0" max="1000000" step="any" bind:value={unidades} />
    </label>
    <label class="campo">
      <span>Se gana con cada una (€)</span>
      <input type="number" required min="0" max="1000000" step="any" bind:value={margen} />
    </label>
    {#if unidades !== null && margen !== null}<p class="muted">Son {euros(unidades * margen)} por hora.</p>{/if}
  {/if}
  <div class="campo">
    <span>Vale desde</span>
    <CampoFecha bind:value={desde} required aria-label="Vale desde" />
  </div>
  <label class="campo">
    <span>De dónde sale la cifra</span>
    <input required maxlength="300" bind:value={motivo} />
  </label>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado || !activo_id}>Guardar</button>
    <button class="btn sutil" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>
