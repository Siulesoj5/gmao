<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { estadoRequisito, ORIGENES, type Requisito } from './vista.ts';

  /** Lo que hay que cumplir: quién lo pide, de dónde sale y cómo se cumple. */
  let {
    lista,
    procesos,
    puede,
    alCambiar,
  }: {
    lista: readonly Requisito[];
    procesos: readonly { id: number; nombre: string }[];
    puede: boolean;
    alCambiar: () => void;
  } = $props();
  const hoy = fechaLocal();
  const VACIO = {
    ...{ que: '', origen: 'cliente' as Requisito['origen'], fuente: '', edicion: '', desde: '', hasta: '' },
    ...{ aplica: true, como: '', proceso_id: 0, responsable_id: 0, revisar: '' },
  };
  let abierto = $state<number | 'nuevo' | null>(null);
  let e = $state({ ...VACIO });
  const personas = api('GET', '/api/asignables').catch(() => []);
  const form = new EstadoForm();
  const abrir = (x: Requisito | null) => {
    e = x
      ? {
          ...{ que: x.que, origen: x.origen, fuente: x.fuente, edicion: x.edicion, aplica: x.aplica, como: x.como },
          ...{ desde: x.desde ?? '', hasta: x.hasta ?? '', revisar: x.revisar ?? '' },
          ...{ proceso_id: x.proceso_id ?? 0, responsable_id: x.responsable_id ?? 0 },
        }
      : { ...VACIO };
    [abierto, form.error] = [x?.id ?? 'nuevo', ''];
  };
  function guardar(ev: SubmitEvent) {
    ev.preventDefault();
    void form.run(async () => {
      const body = {
        ...{ ...$state.snapshot(e), desde: e.desde || null, hasta: e.hasta || null, revisar: e.revisar || null },
        ...{ proceso_id: e.proceso_id || null, responsable_id: e.responsable_id || null },
      };
      if (typeof abierto === 'number')
        await api('PUT', '/api/sistema-calidad/requisitos/{id}', { params: { id: abierto }, body });
      else await api('POST', '/api/sistema-calidad/requisitos', { body });
      avisos.ok('Guardado');
      abierto = null;
      alCambiar();
    });
  }
</script>

{#if abierto !== null}
  <form onsubmit={guardar}>
    <label>Qué se pide <textarea required maxlength="1000" bind:value={e.que}></textarea></label>
    <label>
      Quién lo pide
      <select bind:value={e.origen}>
        {#each Object.entries(ORIGENES) as [k, n] (k)}<option value={k}>{n}</option>{/each}
      </select>
    </label>
    <label>
      De dónde sale
      <input required maxlength="200" placeholder="El contrato, el manual o la norma" bind:value={e.fuente} />
    </label>
    <label>Edición o apartado <input maxlength="60" placeholder="2015, 8.5.1" bind:value={e.edicion} /></label>
    <label>Vale desde <CampoFecha bind:value={e.desde} /></label>
    <label>Vale hasta <CampoFecha bind:value={e.hasta} /></label>
    <label class="marca"><input type="checkbox" bind:checked={e.aplica} /> Nos afecta</label>
    <label>
      {e.aplica ? 'Cómo se cumple' : 'Por qué no nos afecta'}
      <textarea required={!e.aplica} maxlength="1000" bind:value={e.como}></textarea>
    </label>
    <label>
      En qué proceso
      <select bind:value={e.proceso_id}>
        <option value={0}>En ninguno en concreto</option>
        {#each procesos as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
      </select>
    </label>
    <label>
      Quién se ocupa
      <select bind:value={e.responsable_id}>
        <option value={0}>Sin decidir</option>
        {#await personas then l}{#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
      </select>
    </label>
    {#if e.aplica}
      <label>Cuándo se vuelve a comprobar <CampoFecha bind:value={e.revisar} /></label>
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Guardar</button>
      <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Cancelar</button>
    </div>
  </form>
{:else}
  {#if puede}<p>
      <button class="btn primario" type="button" onclick={() => abrir(null)}>Añadir un requisito</button>
    </p>{/if}
  {#each lista as x (x.id)}
    {@const va = estadoRequisito(x, hoy)}
    <article>
      <p class="texto">{x.que} <span class="chapa {va.tono}">{va.nombre}</span></p>
      <p class="muted">
        {[
          `${ORIGENES[x.origen]}: ${x.fuente}${x.edicion ? `, ${x.edicion}` : ''}`,
          x.proceso,
          x.responsable && `se ocupa ${x.responsable}`,
          x.desde && `desde el ${fecha(x.desde)}`,
          x.hasta && `hasta el ${fecha(x.hasta)}`,
          x.revisar && `se vuelve a comprobar el ${fecha(x.revisar)}`,
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {#if x.como}<p class="texto">{x.aplica ? 'Se cumple así' : 'No nos afecta'}: {x.como}</p>{/if}
      {#if puede}<button class="btn sutil" type="button" onclick={() => abrir(x)}>Cambiar</button>{/if}
    </article>
  {:else}
    <p class="muted">Todavía nada. Aquí va lo que piden los clientes, los fabricantes, las normas y la propia casa.</p>
  {/each}
{/if}

<style>
  form {
    display: grid;
    gap: 12px;
    max-width: 560px;
  }
  label:not(.marca) {
    display: grid;
    gap: 4px;
  }
  article {
    padding: 14px 0;
    border-bottom: 1px solid var(--border);
  }
  article p {
    margin: 0 0 6px;
  }
  .texto {
    white-space: pre-line;
    max-width: 90ch;
  }
</style>
