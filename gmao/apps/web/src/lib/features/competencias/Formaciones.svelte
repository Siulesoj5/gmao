<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal, numero } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { type Formacion, MODALIDADES, type Resultado, RESULTADOS, type Todo } from './vista.ts';

  /** Los cursos que vienen y los hechos, y cómo acabó cada persona. */
  let {
    datos,
    propuesta = null,
    alCambiar,
  }: {
    datos: Todo;
    /** Lo que hay que rellenar de entrada, cuando se viene de lo que falta. */
    propuesta?: { competencia: number; personas: number[] } | null;
    alCambiar: () => void;
  } = $props();
  const hoy = fechaLocal();
  const deQue = (id: number) => datos.competencias.find((k) => k.id === id)?.nombre ?? '';
  const nueva = () => ({
    ...{ nombre: '', entidad: '', modalidad: 'presencial' as Formacion['modalidad'], horas: null as number | null },
    ...{ desde: hoy, hasta: '', competencias: [] as number[], personas: [] as number[] },
  });
  let abierta = $state<number | 'nueva' | null>(null);
  let f = $state(nueva());
  let como = $state<Record<number, Resultado>>({});
  const form = new EstadoForm();
  const personas = $derived.by(() => {
    const van = datos.formaciones.find((x) => x.id === abierta)?.personas ?? [];
    const idos = van.filter((v) => !datos.personas.some((p) => p.id === v.usuario_id));
    return [...datos.personas, ...idos.map((v) => ({ id: v.usuario_id, nombre: v.nombre }))];
  });

  function abrir(x: Formacion | null) {
    abierta = x?.id ?? 'nueva';
    f = x
      ? {
          ...{ nombre: x.nombre, entidad: x.entidad, modalidad: x.modalidad, horas: x.horas, desde: x.desde },
          ...{ hasta: x.hasta, competencias: [...x.competencias], personas: x.personas.map((p) => p.usuario_id) },
        }
      : nueva();
    como = Object.fromEntries(x?.personas.map((p) => [p.usuario_id, p.resultado]) ?? []);
    form.error = '';
  }
  untrack(() => {
    if (!propuesta) return;
    abrir(null);
    f.nombre = deQue(propuesta.competencia);
    f.competencias = [propuesta.competencia];
    f.personas = [...propuesta.personas];
  });
  const hacer = (que: () => Promise<unknown>, dicho: string) =>
    form.run(async () => {
      await que();
      avisos.ok(dicho);
      abierta = null;
      alCambiar();
    });
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    const id = abierta;
    const x = $state.snapshot(f);
    const body = {
      ...{ ...x, nombre: x.nombre.trim(), entidad: x.entidad.trim(), hasta: x.hasta || null },
      personas: x.personas.map((p) => ({ usuario_id: p, resultado: como[p] ?? ('apuntada' as const) })),
    };
    void hacer(
      () =>
        typeof id === 'number'
          ? api('PUT', '/api/competencias/formaciones/{id}', { params: { id }, body })
          : api('POST', '/api/competencias/formaciones', { body }),
      'Guardado',
    );
  }
</script>

{#if abierta !== null}
  <form class="formulario" onsubmit={guardar}>
    <label class="campo">Qué formación es <input required maxlength="160" bind:value={f.nombre} /></label>
    <label class="campo">Quién la da <input maxlength="120" bind:value={f.entidad} /></label>
    <label class="campo">
      Cómo es
      <select bind:value={f.modalidad}>
        {#each Object.entries(MODALIDADES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
      </select>
    </label>
    <label class="campo">Horas <input type="number" min="0.25" max="5000" step="any" bind:value={f.horas} /></label>
    <label class="campo">Empieza <CampoFecha required bind:value={f.desde} /></label>
    <label class="campo">Acaba, si no es el mismo día <CampoFecha min={f.desde} bind:value={f.hasta} /></label>
    {#if datos.competencias.length}
      <fieldset>
        <legend>Para qué sirve</legend>
        {#each datos.competencias.filter((k) => k.activa || f.competencias.includes(k.id)) as k (k.id)}
          <label class="opcion">
            <input type="checkbox" value={k.id} bind:group={f.competencias} />{k.nombre}
          </label>
        {/each}
      </fieldset>
    {/if}
    <fieldset>
      <legend>Quién va</legend>
      {#each personas as p (p.id)}
        <div class="persona">
          <label class="opcion"><input type="checkbox" value={p.id} bind:group={f.personas} />{p.nombre}</label>
          {#if f.personas.includes(p.id) && f.desde <= hoy}
            <select
              aria-label="Cómo le fue a {p.nombre}"
              bind:value={() => como[p.id] ?? 'apuntada', (v) => (como[p.id] = v)}
            >
              {#each Object.entries(RESULTADOS) as [v, r] (v)}<option value={v}>{r.nombre}</option>{/each}
            </select>
          {/if}
        </div>
      {/each}
    </fieldset>
    <p class="muted">Superar un curso no cambia el nivel. Se cambia al ver que ya sabe hacerlo.</p>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Guardar</button>
      <button class="btn" type="button" onclick={() => (abierta = null)}>Cancelar</button>
    </div>
  </form>
{:else}
  <button class="btn" type="button" onclick={() => abrir(null)}>Añadir una formación</button>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <ul>
    {#each datos.formaciones as x (x.id)}
      <li>
        <div>
          <strong>{x.nombre}</strong>
          <div class="muted">
            {[
              x.desde === x.hasta ? `El ${fecha(x.desde)}` : `Del ${fecha(x.desde)} al ${fecha(x.hasta)}`,
              MODALIDADES[x.modalidad],
              x.horas ? `${numero(x.horas)} h` : '',
              x.entidad,
            ]
              .filter(Boolean)
              .join('. ')}
          </div>
          {#if x.competencias.length}<div>Para: {x.competencias.map(deQue).join(', ')}</div>{/if}
          <div class="chapas">
            {#each x.personas as p (p.usuario_id)}
              <span class="chapa {RESULTADOS[p.resultado].tono}">{p.nombre}: {RESULTADOS[p.resultado].nombre}</span>
            {/each}
          </div>
        </div>
        <span class="fila">
          <button class="btn" type="button" aria-label="Cambiar {x.nombre}" onclick={() => abrir(x)}>
            {x.desde <= hoy && x.personas.some((p) => p.resultado === 'apuntada') ? 'Decir cómo fue' : 'Cambiar'}
          </button>
          <button
            class="btn sutil"
            type="button"
            disabled={form.ocupado}
            aria-label="Quitar {x.nombre}"
            onclick={() =>
              void hacer(
                () => api('DELETE', '/api/competencias/formaciones/{id}', { params: { id: x.id } }),
                'Quitada',
              )}
          >
            Quitar
          </button>
        </span>
      </li>
    {:else}<li class="muted">No hay ninguna.</li>{/each}
  </ul>
{/if}

<style>
  form {
    max-width: 640px;
  }
  ul {
    list-style: none;
    padding: 0;
    max-width: 820px;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 8px 16px;
    padding: 12px 0;
    border-bottom: 1px solid var(--border);
  }
  fieldset {
    display: grid;
    gap: 8px;
    border: 0;
    padding: 0;
  }
  .persona,
  .chapas,
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 12px;
    align-items: center;
  }
  .chapas {
    margin-top: 6px;
  }
  .chapa {
    white-space: normal;
  }
  .opcion {
    display: inline-flex;
    gap: 6px;
    align-items: center;
  }
</style>
