<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import Valorar from './Valorar.svelte';
  import type { FichaRiesgo, Riesgo } from './vista.ts';

  /** Apuntar un riesgo o una oportunidad, o cambiar sus datos. */
  let {
    inicial = null,
    alGuardar,
    alCancelar,
  }: { inicial?: FichaRiesgo | null; alGuardar: (id: number) => void; alCancelar: () => void } = $props();
  const x = untrack(() => inicial);
  let e = $state({
    ...{ tipo: x?.tipo ?? ('riesgo' as Riesgo['tipo']), titulo: x?.titulo ?? '', descripcion: x?.descripcion ?? '' },
    ...{ proceso_id: x?.proceso_id ?? 0, responsable_id: x?.responsable_id ?? 0, revisar: x?.revisar ?? '' },
  });
  let probabilidad = $state(3);
  let impacto = $state(3);
  const procesos = api('GET', '/api/sistema-calidad').then((s) => s.procesos.filter((p) => !p.retirado));
  const personas = api('GET', '/api/asignables').catch(() => []);
  const form = new EstadoForm();
  function guardar(ev: SubmitEvent) {
    ev.preventDefault();
    void form.run(async () => {
      const body = {
        ...{ ...$state.snapshot(e), proceso_id: e.proceso_id || null },
        ...{ responsable_id: e.responsable_id || null, revisar: e.revisar || null },
      };
      if (x) await api('PUT', '/api/sistema-calidad/riesgos/{id}', { params: { id: x.id }, body });
      const id = x
        ? x.id
        : (await api('POST', '/api/sistema-calidad/riesgos', { body: { ...body, probabilidad, impacto } })).id;
      avisos.ok('Guardado');
      alGuardar(id);
    });
  }
</script>

<form onsubmit={guardar}>
  <label>
    Qué es
    <select bind:value={e.tipo}>
      <option value="riesgo">Un riesgo: algo que puede salir mal</option>
      <option value="oportunidad">Una oportunidad: algo que se puede aprovechar</option>
    </select>
  </label>
  <label>
    En pocas palabras
    <input
      required
      maxlength="160"
      placeholder={e.tipo === 'riesgo' ? 'Que falte el único que sabe ajustar la prensa' : 'Vender también las piezas'}
      bind:value={e.titulo}
    />
  </label>
  <label>Por qué, y qué pasaría <textarea maxlength="2000" bind:value={e.descripcion}></textarea></label>
  {#if !x}<Valorar tipo={e.tipo} bind:probabilidad bind:impacto />{/if}
  <label>
    En qué proceso
    <select bind:value={e.proceso_id}>
      <option value={0}>En ninguno en concreto</option>
      {#await procesos then l}{#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
    </select>
  </label>
  <label>
    Quién lo lleva
    <select bind:value={e.responsable_id}>
      <option value={0}>Sin decidir</option>
      {#await personas then l}{#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
    </select>
  </label>
  <label>Cuándo se vuelve a mirar <CampoFecha bind:value={e.revisar} /></label>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Guardar</button>
    <button class="btn sutil" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>

<style>
  form {
    display: grid;
    gap: 12px;
    max-width: 560px;
  }
  label {
    display: grid;
    gap: 4px;
  }
</style>
