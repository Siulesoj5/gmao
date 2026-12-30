<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { APARTADOS, type FichaRevision } from './vista.ts';

  /** Preparar una revisión por la dirección, o apuntar lo que se ha hablado en ella. */
  let {
    inicial = null,
    alGuardar,
    alCancelar,
  }: { inicial?: FichaRevision | null; alGuardar: (id: number) => void; alCancelar: () => void } = $props();
  const x = untrack(() => inicial);
  const hoy = fechaLocal();
  let e = $state({
    ...{ titulo: x?.titulo ?? '', fecha: x?.fecha ?? hoy, desde: x?.desde ?? '', hasta: x?.hasta ?? hoy },
    ...{ asistentes: x?.asistentes ?? '', cambios: x?.cambios ?? '', clientes: x?.clientes ?? '' },
    ...{ recursos: x?.recursos ?? '', mejoras: x?.mejoras ?? '', decisiones: x?.decisiones ?? '' },
    ...{ proxima: x?.proxima ?? '', responsable_id: x?.responsable_id ?? 0 },
  });
  const personas = api('GET', '/api/asignables').catch(() => []);
  const form = new EstadoForm();
  function guardar(ev: SubmitEvent) {
    ev.preventDefault();
    void form.run(async () => {
      const body = { ...$state.snapshot(e), proxima: e.proxima || null, responsable_id: e.responsable_id || null };
      if (x) await api('PUT', '/api/sistema-calidad/revisiones/{id}', { params: { id: x.id }, body });
      const id = x ? x.id : (await api('POST', '/api/sistema-calidad/revisiones', { body })).id;
      avisos.ok('Guardado');
      alGuardar(id);
    });
  }
</script>

<form onsubmit={guardar}>
  <label>Título <input required maxlength="160" placeholder="Revisión de este año" bind:value={e.titulo} /></label>
  <label>Cuándo es <CampoFecha required bind:value={e.fecha} /></label>
  <label>Se repasa desde <CampoFecha required bind:value={e.desde} /></label>
  <label>Hasta <CampoFecha required bind:value={e.hasta} /></label>
  <label>
    Quién la prepara
    <select bind:value={e.responsable_id}>
      <option value={0}>Sin decidir</option>
      {#await personas then l}{#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
    </select>
  </label>
  {#if x}
    <label>
      Quién ha estado
      <input maxlength="1000" placeholder="La gerente y los jefes de taller y almacén" bind:value={e.asistentes} />
    </label>
    {#each APARTADOS as a (a.campo)}
      <label>
        {a.nombre}
        <textarea rows="3" maxlength="4000" placeholder={a.ayuda} bind:value={e[a.campo]}></textarea>
      </label>
    {/each}
    <label>Cuándo será la siguiente <CampoFecha bind:value={e.proxima} /></label>
  {/if}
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
    max-width: 640px;
  }
  label {
    display: grid;
    gap: 4px;
  }
</style>
