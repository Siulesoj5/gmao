<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import type { FichaAutoevaluacion } from './vista.ts';

  /** Empezar una autoevaluación, o cambiar sus datos. El modelo se elige al empezar y ya no se cambia. */
  let {
    inicial = null,
    alGuardar,
    alCancelar,
  }: { inicial?: FichaAutoevaluacion | null; alGuardar: (id: number) => void; alCancelar: () => void } = $props();
  const x = untrack(() => inicial);
  let titulo = $state(x?.titulo ?? '');
  let alcance = $state(x?.alcance ?? '');
  let modelo_id = $state(0);
  let responsable_id = $state(x?.responsable_id ?? 0);
  let fecha_limite = $state(x?.fecha_limite ?? '');
  const modelos = x ? null : api('GET', '/api/autoevaluaciones/modelos');
  const personas = api('GET', '/api/asignables').catch(() => []);
  const form = new EstadoForm();
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = {
        ...{ titulo: titulo.trim(), alcance, responsable_id: responsable_id || null },
        fecha_limite: fecha_limite || null,
      };
      if (x) await api('PUT', '/api/autoevaluaciones/{id}', { params: { id: x.id }, body });
      const id = x
        ? x.id
        : (await api('POST', '/api/autoevaluaciones', { body: { ...body, modelo_id: modelo_id || null } })).id;
      avisos.ok('Guardado');
      alGuardar(id);
    });
  }
</script>

<form onsubmit={guardar}>
  <label>Título <input required maxlength="160" placeholder="Autoevaluación de este año" bind:value={titulo} /></label>
  {#if modelos}
    <label>
      Con qué modelo
      <select bind:value={modelo_id}>
        {#await modelos then l}
          {#each l.modelos as m (m.id)}
            <option value={m.id ?? 0}>{m.nombre}{m.numero ? `, versión ${m.numero}` : ''}</option>
          {/each}
        {/await}
      </select>
    </label>
  {/if}
  <label>
    Qué abarca
    <textarea maxlength="1000" placeholder="Todo el taller, sin las oficinas" bind:value={alcance}></textarea>
  </label>
  <label>
    Quién la lleva
    <select bind:value={responsable_id}>
      <option value={0}>Sin decidir</option>
      {#await personas then l}{#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
    </select>
  </label>
  <label>Para cuándo <CampoFecha bind:value={fecha_limite} /></label>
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
