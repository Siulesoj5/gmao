<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import type { ListaAuditoria } from './auditorias.ts';

  /** Las listas de preguntas: se preparan una vez y sirven para todas las auditorías de esa clase. */
  let { puede }: { puede: boolean } = $props();
  const leer = () => api('GET', '/api/auditorias-calidad/listas');
  let listas = $state(leer());
  const documentos = api('GET', '/api/documentos').catch(() => []);
  let id = $state<number | null>(null);
  let nombre = $state('');
  let retirada = $state(false);
  let preguntas = $state<{ pregunta: string; requisito: string; documento_id: number }[]>([]);
  const form = new EstadoForm();
  const vacia = () => ({ pregunta: '', requisito: '', documento_id: 0 });

  function editar(l: ListaAuditoria | null) {
    [id, nombre, retirada] = [l?.id ?? 0, l?.nombre ?? '', l?.retirada ?? false];
    preguntas = l ? l.preguntas.map((p) => ({ ...p, documento_id: p.documento_id ?? 0 })) : [vacia()];
  }
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = {
        ...{ nombre: nombre.trim(), retirada },
        preguntas: preguntas.map((p) => ({ ...p, documento_id: p.documento_id || null })),
      };
      if (id) await api('PUT', '/api/auditorias-calidad/listas/{id}', { params: { id }, body });
      else await api('POST', '/api/auditorias-calidad/listas', { body });
      avisos.ok('Lista guardada');
      id = null;
      listas = leer();
    });
  }
</script>

{#if id !== null}
  <form class="lista" onsubmit={guardar}>
    <label>Nombre <input required maxlength="120" placeholder="Almacén" bind:value={nombre} /></label>
    {#each preguntas as p, i (i)}
      <fieldset>
        <legend>Pregunta {i + 1}</legend>
        <label>
          Qué se mira
          <input required maxlength="500" placeholder="¿Está apartado lo caducado?" bind:value={p.pregunta} />
        </label>
        <label>
          Qué se pide
          <input maxlength="300" placeholder="ISO 9001, apartado 8.7" bind:value={p.requisito} />
        </label>
        <label>
          Documento donde lo dice
          <select bind:value={p.documento_id}>
            <option value={0}>Ninguno</option>
            {#await documentos then l}
              {#each l as d (d.id)}<option value={d.id}>{d.codigo} · {d.titulo}</option>{/each}
            {/await}
          </select>
        </label>
        {#if preguntas.length > 1}
          <button class="btn sutil" type="button" onclick={() => preguntas.splice(i, 1)}>Quitar</button>
        {/if}
      </fieldset>
    {/each}
    <button class="btn" type="button" disabled={preguntas.length >= 200} onclick={() => preguntas.push(vacia())}>
      <Icono nombre="plus" tamano={15} />Otra pregunta
    </button>
    {#if id}
      <label class="marca"><input type="checkbox" bind:checked={retirada} /> Ya no se usa</label>
      <p class="muted">Las auditorías que ya han empezado se quedan con las preguntas que tenían.</p>
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Guardar</button>
      <button class="btn sutil" type="button" onclick={() => (id = null)}>Cancelar</button>
    </div>
  </form>
{:else}
  <Cargando promesa={listas}>
    {#snippet children(l)}
      {#each l as x (x.id)}
        <details>
          <summary>
            <strong>{x.nombre}</strong>
            <span class="muted">{x.preguntas.length} preguntas · versión {x.version}</span>
            {#if x.retirada}<span class="chapa gris">Ya no se usa</span>{/if}
          </summary>
          <ol>
            {#each x.preguntas as p, i (i)}
              <li>
                {p.pregunta}{#if p.requisito}<span class="muted"> · {p.requisito}</span>{/if}
              </li>
            {/each}
          </ol>
          {#if puede}<button class="btn" type="button" onclick={() => editar(x)}>Cambiar</button>{/if}
        </details>
      {:else}
        <p class="muted">Todavía no hay ninguna. Una lista ahorra escribir las mismas preguntas cada vez.</p>
      {/each}
      {#if puede}
        <button class="btn primario" type="button" onclick={() => editar(null)}>
          <Icono nombre="plus" tamano={15} />Nueva lista
        </button>
      {/if}
    {/snippet}
  </Cargando>
{/if}

<style>
  .lista {
    display: grid;
    gap: 14px;
    max-width: 640px;
  }
  .lista label:not(.marca) {
    display: grid;
    gap: 4px;
  }
  fieldset {
    display: grid;
    gap: 10px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 12px;
    min-width: 0;
  }
  .lista .btn:not(.primario) {
    justify-self: start;
  }
  details {
    border-bottom: 1px solid var(--border);
    padding: 10px 0;
    margin-bottom: 10px;
  }
  summary {
    cursor: pointer;
  }
</style>
