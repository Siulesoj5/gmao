<script lang="ts">
  import { untrack } from 'svelte';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { MODELOS, PERIODOS } from './informes.ts';

  /** Qué lleva un informe, en qué orden, cada cuánto se hace y a quién se avisa. */
  type D = Respuesta<'/api/informes'>;
  let {
    plantilla = null,
    apartados,
    alGuardar,
    alCancelar,
  }: {
    plantilla?: D['plantillas'][number] | null;
    apartados: D['apartados'];
    alGuardar: () => void;
    alCancelar: () => void;
  } = $props();
  const p = untrack(() => plantilla);
  let nombre = $state(p?.nombre ?? '');
  let periodo = $state<keyof typeof PERIODOS>(p?.periodo ?? 'mes');
  let elegidos = $state<string[]>(p?.apartados ?? []);
  let introduccion = $state(p?.introduccion ?? '');
  let sola = $state(p?.sola ?? false);
  let activa = $state(p?.activa ?? true);
  let destinatarios = $state<number[]>(p?.destinatarios ?? []);
  const personas = api('GET', '/api/asignables').catch(() => []);
  const form = new EstadoForm();
  const nombreDe = (clave: string) => apartados.find((a) => a.clave === clave)?.nombre ?? clave;

  function partir(i: number) {
    const m = MODELOS[i];
    if (m) [nombre, periodo, elegidos] = [m.nombre, m.periodo, [...m.apartados]];
  }
  function subir(i: number) {
    const l = [...elegidos];
    [l[i - 1], l[i]] = [l[i]!, l[i - 1]!];
    elegidos = l;
  }
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const body = { nombre, periodo, apartados: elegidos, introduccion, sola, destinatarios };
      if (p) await api('PUT', '/api/informes/plantillas/{id}', { params: { id: p.id }, body: { ...body, activa } });
      else await api('POST', '/api/informes/plantillas', { body });
      avisos.ok('Plantilla guardada');
      alGuardar();
    });
  }
</script>

<form class="formulario" onsubmit={guardar}>
  {#if !p}
    <label class="campo">
      <span>Empezar por</span>
      <select onchange={(e) => partir(Number(e.currentTarget.value))}>
        <option value="-1">Una en blanco</option>
        {#each MODELOS as m, i (m.nombre)}<option value={i}>{m.nombre}</option>{/each}
      </select>
    </label>
  {/if}
  <label class="campo">
    <span>Nombre</span>
    <input required maxlength="120" bind:value={nombre} />
  </label>
  <label class="campo">
    <span>Cada cuánto</span>
    <select bind:value={periodo}>
      {#each Object.entries(PERIODOS) as [k, v] (k)}<option value={k}>{v}</option>{/each}
    </select>
  </label>
  <fieldset>
    <legend>Qué lleva</legend>
    <ol>
      {#each elegidos as clave, i (clave)}
        <li>
          {nombreDe(clave)}
          <button
            class="btn sutil"
            type="button"
            disabled={i === 0}
            aria-label="Subir {nombreDe(clave)}"
            onclick={() => subir(i)}
          >
            <Icono nombre="arrow-up" tamano={14} />
          </button>
          <button
            class="btn sutil"
            type="button"
            aria-label="Quitar {nombreDe(clave)}"
            onclick={() => (elegidos = elegidos.filter((x) => x !== clave))}
          >
            <Icono nombre="x" tamano={14} />
          </button>
        </li>
      {/each}
    </ol>
    <div class="fila">
      {#each apartados.filter((a) => !elegidos.includes(a.clave)) as a (a.clave)}
        <button class="btn" type="button" onclick={() => (elegidos = [...elegidos, a.clave])}>
          <Icono nombre="plus" tamano={14} />{a.nombre}
        </button>
      {/each}
    </div>
  </fieldset>
  <label class="campo">
    <span>Introducción</span>
    <textarea rows="2" maxlength="2000" placeholder="Sale al principio de todos" bind:value={introduccion}></textarea>
  </label>
  <fieldset>
    <legend>A quién se avisa cuando esté aprobado</legend>
    <div class="fila">
      {#await personas then l}
        {#each l as x (x.id)}
          <label class="persona"><input type="checkbox" value={x.id} bind:group={destinatarios} /> {x.nombre}</label>
        {/each}
      {/await}
    </div>
  </fieldset>
  <label class="fila">
    <input type="checkbox" bind:checked={sola} /><span class="junto">Que se prepare solo al acabar cada periodo</span>
  </label>
  {#if p}<label class="fila">
      <input type="checkbox" bind:checked={activa} /><span class="junto">Se usa</span>
    </label>{/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado || !elegidos.length}>Guardar la plantilla</button>
    <button class="btn sutil" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>

<style>
  fieldset {
    border: 0;
    padding: 0;
    margin: 12px 0;
  }
  legend {
    font-size: 13px;
    color: var(--muted);
    padding: 0;
  }
  ol {
    margin: 6px 0;
    padding-left: 22px;
  }
  .junto {
    flex: 1;
  }
  .persona {
    display: inline-flex;
    gap: 6px;
    align-items: center;
  }
</style>
