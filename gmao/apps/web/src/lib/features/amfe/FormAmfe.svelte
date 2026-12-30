<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import type { FichaAmfe } from './vista.ts';

  /** De qué es un AMFE: una máquina, una clase de máquinas o una forma de trabajar. */
  let {
    inicial = null,
    alGuardar,
    alCancelar,
  }: { inicial?: FichaAmfe | null; alGuardar: (id: number) => void; alCancelar: () => void } = $props();
  const x = untrack(() => inicial);
  let titulo = $state(x?.titulo ?? '');
  let alcance = $state(x?.alcance ?? '');
  let de = $state<'maquina' | 'clase' | 'trabajo'>(x?.clase_id ? 'clase' : x && !x.activo_id ? 'trabajo' : 'maquina');
  let activo_id = $state(x?.activo_id ?? 0);
  let clase_id = $state(x?.clase_id ?? 0);
  let responsable_id = $state(x?.responsable_id ?? 0);
  let revisar = $state(x?.revisar ?? '');
  const activos = api('GET', '/api/activos');
  const clases = api('GET', '/api/taxonomia').then((t) => t.clases);
  const personas = api('GET', '/api/asignables').catch(() => []);
  const form = new EstadoForm();
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = {
        ...{ titulo: titulo.trim(), alcance, responsable_id: responsable_id || null, revisar: revisar || null },
        activo_id: de === 'maquina' ? activo_id || null : null,
        clase_id: de === 'clase' ? clase_id || null : null,
      };
      if (x) await api('PUT', '/api/amfes/{id}', { params: { id: x.id }, body });
      const id = x ? x.id : (await api('POST', '/api/amfes', { body })).id;
      avisos.ok('Guardado');
      alGuardar(id);
    });
  }
</script>

<form onsubmit={guardar}>
  <label>Título <input required maxlength="160" placeholder="Cabezal del torno" bind:value={titulo} /></label>
  <label>
    De qué es
    <select bind:value={de}>
      <option value="maquina">De una máquina</option>
      <option value="clase">De todas las máquinas de una clase</option>
      <option value="trabajo">De una forma de trabajar</option>
    </select>
  </label>
  {#if de === 'maquina'}
    <label>
      Máquina
      <select required bind:value={activo_id}>
        <option value={0} disabled>Elige…</option>
        {#await activos then l}{#each l as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}{/await}
      </select>
    </label>
  {:else if de === 'clase'}
    <label>
      Clase
      <select required bind:value={clase_id}>
        <option value={0} disabled>Elige…</option>
        {#await clases then l}{#each l as c (c.id)}<option value={c.id}>{c.nombre}</option>{/each}{/await}
      </select>
    </label>
  {/if}
  <label>
    Qué abarca y qué deja fuera
    <textarea maxlength="1000" placeholder="El cabezal y su motor. Los avances van aparte." bind:value={alcance}
    ></textarea>
  </label>
  <label>
    Quién lo lleva
    <select bind:value={responsable_id}>
      <option value={0}>Sin decidir</option>
      {#await personas then l}{#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
    </select>
  </label>
  <label>Cuándo toca revisarlo <CampoFecha bind:value={revisar} /></label>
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
