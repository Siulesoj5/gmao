<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import { leerLista } from '#lib/features/maestros/listas.ts';
  import { PRIORIDADES } from '#lib/features/ordenes/etiquetas.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Adelantar o retrasar una orden al planificar, sin cambiar su prioridad ni sus plazos. */
  let {
    orden,
    alGuardar,
    alCancelar,
  }: {
    orden: { id: number; prioridad: number; plan_prioridad: number | null };
    alGuardar: () => void;
    alCancelar: () => void;
  } = $props();
  const motivos = leerLista('motivos_planificar').then((l) => l.filas.filter((f) => f.activo));
  const form = new EstadoForm();
  let como = $state(untrack(() => orden.plan_prioridad ?? 0));
  let motivo = $state('');
  let nota = $state('');
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('PUT', '/api/ordenes/{id}/prioridad-plan', {
        params: { id: orden.id },
        body: { prioridad: como || null, motivo: como ? motivo : '', nota: nota.trim() },
      });
      avisos.ok('Guardado');
      alGuardar();
    });
  }
</script>

<form onsubmit={guardar}>
  <label>
    <span>Se planifica como</span>
    <select bind:value={como}>
      <option value={0}>La suya: {PRIORIDADES[orden.prioridad]?.toLowerCase()}</option>
      {#each Object.entries(PRIORIDADES).filter(([v]) => Number(v) !== orden.prioridad) as [v, n] (v)}
        <option value={Number(v)}>{n}</option>
      {/each}
    </select>
  </label>
  {#if como}
    <label>
      <span>Por qué</span>
      <select required bind:value={motivo}>
        <option value="">Elige…</option>
        {#await motivos then l}{#each l as m (m.codigo)}<option value={m.codigo}>{m.nombre}</option>{/each}{/await}
      </select>
    </label>
    <label><span>Nota</span><input maxlength="300" placeholder="Añadir" bind:value={nota} /></label>
  {/if}
  <small class="muted">Su prioridad y sus plazos no cambian.</small>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario peq" disabled={form.ocupado || como === (orden.plan_prioridad ?? 0)}>Guardar</button>
    <button class="btn sutil peq" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>

<style>
  form {
    display: grid;
    gap: 8px;
    margin-top: 6px;
  }
  label {
    display: grid;
    gap: 3px;
  }
  select,
  input {
    width: 100%;
  }
  p {
    margin: 0;
  }
</style>
