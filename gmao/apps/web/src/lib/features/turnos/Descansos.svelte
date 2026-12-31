<script lang="ts">
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { pegaEnTexto } from './vista.ts';

  /** Quién no descansa lo que toca o pasa de horas en las próximas cuatro semanas, y lo que marca el convenio. */
  let { datos, alCambiar }: { datos: Respuesta<'/api/turnos/descansos'>; alCambiar: () => void } = $props();
  let abierto = $state(false);
  let todos = $state(false);
  let r = $state<{ [K in 'descanso_h' | 'dia_h' | 'semana_h' | 'descanso_semana_h']: number | null }>({
    ...{ descanso_h: null, dia_h: null, semana_h: null, descanso_semana_h: null },
  });
  let fuente = $state('');
  const form = new EstadoForm();
  const visibles = $derived(todos ? datos.avisos : datos.avisos.slice(0, 10));
  function abrir() {
    ({ fuente, ...r } = datos.reglas);
    abierto = true;
  }
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const n = (v: number | null) => v ?? 0;
      await api('PUT', '/api/turnos/reglas', {
        body: {
          ...{ descanso_h: n(r.descanso_h), dia_h: n(r.dia_h), semana_h: n(r.semana_h) },
          ...{ descanso_semana_h: n(r.descanso_semana_h), fuente: fuente.trim() },
        },
      });
      avisos.ok('Guardado');
      abierto = false;
      alCambiar();
    });
  }
</script>

<p class="muted">
  Se mira que haya {numero(datos.reglas.descanso_h)} h entre turno y turno y {numero(datos.reglas.descanso_semana_h)} h seguidas
  cada semana, y que no pasen de {numero(datos.reglas.dia_h)} h al día ni de {numero(datos.reglas.semana_h)} a la semana.
  Sale de: {datos.reglas.fuente}. El programa avisa, pero no impide poner el turno.
</p>
<ul>
  {#each visibles as x (`${x.persona_id}/${x.dia}/${x.que}`)}
    <li><strong>{x.persona}</strong>: {pegaEnTexto(x)}</li>
  {:else}<li class="muted">Todo bien en las próximas cuatro semanas.</li>{/each}
</ul>
{#if datos.avisos.length > visibles.length}
  <button class="btn sutil" type="button" onclick={() => (todos = true)}>Ver los {datos.avisos.length}</button>
{/if}
{#if abierto}
  <form class="formulario" onsubmit={guardar}>
    <label class="campo">
      Horas de descanso entre turno y turno
      <input type="number" required min="0" max="24" step="0.5" bind:value={r.descanso_h} />
    </label>
    <label class="campo">
      Horas al día, como mucho <input type="number" required min="1" max="24" step="0.5" bind:value={r.dia_h} />
    </label>
    <label class="campo">
      Horas a la semana, como mucho
      <input type="number" required min="1" max="168" step="0.5" bind:value={r.semana_h} />
    </label>
    <label class="campo">
      Horas seguidas de descanso cada semana
      <input type="number" required min="0" max="72" step="0.5" bind:value={r.descanso_semana_h} />
    </label>
    <label class="campo">
      De dónde sale
      <input required maxlength="200" placeholder="Convenio del metal, artículo…" bind:value={fuente} />
    </label>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Guardar</button>
      <button class="btn" type="button" onclick={() => (abierto = false)}>Cancelar</button>
    </div>
  </form>
{:else}
  <button class="btn" type="button" onclick={abrir}>Poner lo de vuestro convenio</button>
{/if}

<style>
  p,
  ul {
    max-width: 820px;
  }
  ul {
    list-style: none;
    padding: 0;
  }
  li {
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  form {
    max-width: 560px;
    margin-top: 12px;
  }
  .fila {
    display: flex;
    gap: 10px;
  }
</style>
