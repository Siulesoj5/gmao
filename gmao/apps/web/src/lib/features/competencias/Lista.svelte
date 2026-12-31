<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import type { Competencia, Todo } from './vista.ts';

  /** Lo que hay que saber hacer en el taller. */
  let { datos, alCambiar }: { datos: Todo; alCambiar: () => void } = $props();
  const vacia = { nombre: '', familia: '', criterios: '', fuente: '', critica: false, activa: true };
  let abierta = $state<number | 'nueva' | null>(null);
  let f = $state({ ...vacia });
  const form = new EstadoForm();
  function abrir(k: Competencia | null) {
    abierta = k?.id ?? 'nueva';
    const { nombre, familia, criterios, fuente, critica, activa } = k ?? vacia;
    f = { nombre, familia, criterios, fuente, critica, activa };
    form.error = '';
  }
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    const id = abierta;
    const body = $state.snapshot(f);
    void form.run(async () => {
      if (typeof id === 'number') await api('PUT', '/api/competencias/{id}', { params: { id }, body });
      else await api('POST', '/api/competencias', { body });
      avisos.ok('Guardado');
      abierta = null;
      alCambiar();
    });
  }
</script>

{#snippet formulario()}
  <form class="formulario" onsubmit={guardar}>
    <label class="campo">
      Qué hay que saber hacer
      <input required maxlength="160" placeholder="Alinear un acoplamiento con comparador" bind:value={f.nombre} />
    </label>
    <label class="campo">
      Familia <input maxlength="60" list="familias" placeholder="Mecánica" bind:value={f.familia} />
      <datalist id="familias">
        {#each [...new Set(datos.competencias.map((k) => k.familia).filter(Boolean))] as x (x)}
          <option value={x}></option>
        {/each}
      </datalist>
    </label>
    <label class="campo">
      Cómo se comprueba
      <textarea
        rows="3"
        maxlength="1000"
        placeholder="Lo deja dentro de la tolerancia del fabricante, sin que nadie le ayude"
        bind:value={f.criterios}></textarea>
    </label>
    <label class="campo">
      De dónde sale <input maxlength="200" placeholder="Manual del fabricante, procedimiento…" bind:value={f.fuente} />
    </label>
    <label class="opcion">
      <input type="checkbox" bind:checked={f.critica} />Es crítica: tienen que saber hacerla solas dos personas
    </label>
    {#if abierta !== 'nueva'}
      <label class="opcion"><input type="checkbox" bind:checked={f.activa} />Se sigue usando</label>
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Guardar</button>
      <button class="btn" type="button" onclick={() => (abierta = null)}>Cancelar</button>
    </div>
  </form>
{/snippet}

{#if abierta === 'nueva'}
  {@render formulario()}
{:else}
  <button class="btn" type="button" onclick={() => abrir(null)}>Añadir algo que hay que saber</button>
{/if}
<ul>
  {#each datos.competencias as k (k.id)}
    <li>
      {#if abierta === k.id}
        {@render formulario()}
      {:else}
        <div>
          <strong>{k.nombre}</strong>
          {#if k.critica}<span class="chapa violeta">Crítica</span>{/if}
          {#if !k.activa}<span class="chapa gris">Ya no se usa</span>{/if}
          <div class="muted">{[k.familia, k.criterios, k.fuente].filter(Boolean).join('. ')}</div>
        </div>
        <button class="btn sutil" type="button" aria-label="Cambiar {k.nombre}" onclick={() => abrir(k)}>
          Cambiar
        </button>
      {/if}
    </li>
  {/each}
</ul>

<style>
  form {
    max-width: 640px;
    width: 100%;
    margin: 12px 0;
  }
  ul {
    list-style: none;
    padding: 0;
    max-width: 820px;
  }
  li {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
  }
  .fila,
  .opcion {
    display: flex;
    gap: 10px;
    align-items: center;
  }
</style>
