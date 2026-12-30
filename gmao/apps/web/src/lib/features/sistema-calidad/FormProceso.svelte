<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { type Proceso, TIPOS_PROCESO } from './vista.ts';

  /** Un proceso: qué recibe, qué da y a quién, quién lo lleva y qué le hace falta. */
  let {
    inicial = null,
    procesos,
    alGuardar,
    alCancelar,
  }: {
    inicial?: Proceso | null;
    procesos: readonly Proceso[];
    alGuardar: () => void;
    alCancelar: () => void;
  } = $props();
  const x = untrack(() => inicial);
  let e = $state({
    ...{ nombre: x?.nombre ?? '', tipo: x?.tipo ?? ('principal' as Proceso['tipo']), para_que: x?.para_que ?? '' },
    ...{ entradas: x?.entradas ?? '', salidas: x?.salidas ?? '', recursos: x?.recursos ?? '' },
    ...{ responsable_id: x?.responsable_id ?? 0, retirado: x?.retirado ?? false },
  });
  let habilitacion = $state(x?.habilitacion ?? '');
  let da_a = $state((x?.da_a ?? []).map((d) => ({ ...d })));
  let documentos = $state((x?.documentos ?? []).map((d) => d.id));
  const otros = $derived(procesos.filter((p) => p.id !== x?.id && !p.retirado));
  const personas = api('GET', '/api/asignables').catch(() => []);
  const todos = api('GET', '/api/documentos').catch(() => []);
  const form = new EstadoForm();
  function guardar(ev: SubmitEvent) {
    ev.preventDefault();
    void form.run(async () => {
      const body = {
        ...{ ...$state.snapshot(e), responsable_id: e.responsable_id || null, habilitacion: habilitacion || null },
        ...{ da_a: $state.snapshot(da_a), documentos: $state.snapshot(documentos).filter(Boolean) },
      };
      if (x) await api('PUT', '/api/sistema-calidad/procesos/{id}', { params: { id: x.id }, body });
      else await api('POST', '/api/sistema-calidad/procesos', { body });
      avisos.ok('Guardado');
      alGuardar();
    });
  }
</script>

<form onsubmit={guardar}>
  <label>Nombre <input required maxlength="120" placeholder="Mantenimiento" bind:value={e.nombre} /></label>
  <label>
    De qué tipo
    <select bind:value={e.tipo}>
      {#each Object.entries(TIPOS_PROCESO) as [k, t] (k)}<option value={k}>{t.nombre}</option>{/each}
    </select>
    <span class="muted">{TIPOS_PROCESO[e.tipo].que}</span>
  </label>
  <label>Para qué sirve <input maxlength="500" bind:value={e.para_que} /></label>
  <label>
    Qué recibe
    <textarea maxlength="1000" placeholder="Avisos de avería, planes" bind:value={e.entradas}></textarea>
  </label>
  <label>
    Qué sale de él
    <textarea maxlength="1000" placeholder="Máquinas listas" bind:value={e.salidas}></textarea>
  </label>
  <fieldset>
    <legend>Qué le da a otros procesos</legend>
    {#each da_a as d, i (d)}
      <div class="linea">
        <select aria-label="A qué proceso" required bind:value={d.proceso_id}>
          {#each otros as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
        </select>
        <input aria-label="Qué le da" required maxlength="200" placeholder="Qué le da" bind:value={d.que} />
        <button class="btn sutil" type="button" onclick={() => da_a.splice(i, 1)}>Quitar</button>
      </div>
    {/each}
    {#if otros.length > da_a.length}
      <button
        class="btn"
        type="button"
        onclick={() =>
          da_a.push({ proceso_id: otros.find((p) => !da_a.some((d) => d.proceso_id === p.id))!.id, que: '' })}
      >
        Añadir uno
      </button>
    {:else if !otros.length}<span class="muted">Cuando haya más procesos se podrán unir.</span>{/if}
  </fieldset>
  <label>
    Quién lo lleva
    <select bind:value={e.responsable_id}>
      <option value={0}>Sin decidir</option>
      {#await personas then l}{#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
    </select>
  </label>
  <label>
    Qué hace falta <textarea maxlength="1000" placeholder="Personas, máquinas, programas" bind:value={e.recursos}
    ></textarea>
  </label>
  <label>
    Qué formación hace falta
    <SelectorMaestro lista="habilitaciones" vacio="Ninguna en concreto" bind:valor={habilitacion} />
  </label>
  <fieldset>
    <legend>Sus procedimientos</legend>
    {#await todos then l}
      {#each documentos as d, i (i)}
        <div class="linea">
          <select aria-label="Documento" value={d} onchange={(ev) => (documentos[i] = Number(ev.currentTarget.value))}>
            <option value={0}>Elige uno…</option>
            {#each l as o (o.id)}
              <option value={o.id} disabled={o.id !== d && documentos.includes(o.id)}>{o.codigo} · {o.titulo}</option>
            {/each}
          </select>
          <button class="btn sutil" type="button" onclick={() => documentos.splice(i, 1)}>Quitar</button>
        </div>
      {/each}
      {#if l.length > documentos.length}
        <button class="btn" type="button" onclick={() => documentos.push(0)}>Añadir uno</button>
      {/if}
    {/await}
    <span class="muted">Se guardan en Procedimientos y documentación. Aquí solo se dice cuáles son.</span>
  </fieldset>
  {#if x}
    <label class="marca"><input type="checkbox" bind:checked={e.retirado} /> Ya no se hace</label>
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
    gap: 14px;
    max-width: 640px;
  }
  label:not(.marca) {
    display: grid;
    gap: 4px;
  }
  fieldset {
    border: 0;
    padding: 0;
    margin: 0;
    min-width: 0;
    display: grid;
    gap: 8px;
    justify-items: start;
  }
  legend {
    padding: 0;
    margin-bottom: 4px;
  }
  .linea {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    width: 100%;
  }
  .linea select,
  .linea input {
    flex: 1 1 200px;
    min-width: 0;
  }
</style>
