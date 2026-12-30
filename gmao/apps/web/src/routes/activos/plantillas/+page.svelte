<script lang="ts">
  import { untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { TIPOS_CAMPO } from '#lib/features/activos/tecnica.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Qué datos técnicos se piden a cada clase de máquina. Se guarda por versiones y no borra nada de lo ya puesto. */
  type Plantilla = Respuesta<'/api/plantillas-tecnicas/{clase}'>;
  type Campo = Plantilla['campos'][number];
  let clase = $state(Number(page.url.searchParams.get('clase')) || 0);
  let clases = $state.raw<{ id: number; nombre: string }[]>([]);
  let plantilla = $state<Plantilla | null>(null);
  /** Cada dato con un número fijo, para que la lista no se mezcle al añadir o quitar. */
  let campos = $state<(Campo & { n: number; lista: string })[]>([]);
  let motivo = $state('');
  let impacto = $state.raw<{ nombre: string; cambia: boolean; maquinas: number }[] | null>(null);
  const form = new EstadoForm();
  let siguiente = 0;

  void api('GET', '/api/taxonomia').then(
    (t) => {
      clases = t.clases;
      if (!clase && clases[0]) clase = clases[0].id;
    },
    () => undefined,
  );
  async function leer(id: number) {
    const p = await api('GET', '/api/plantillas-tecnicas/{clase}', { params: { clase: id } });
    if (id !== clase) return;
    plantilla = p;
    campos = p.campos.map((x) => ({ ...x, n: siguiente++, lista: x.opciones.join('\n') }));
    motivo = '';
    impacto = null;
  }
  $effect(() => {
    const id = clase;
    if (id) untrack(() => void form.run(() => leer(id)));
  });

  const anadir = () =>
    campos.push({
      ...{ n: siguiente++, clave: '', nombre: '', tipo: 'numero', unidad: '', minimo: null, maximo: null },
      ...{ decimales: 0, opciones: [], ayuda: '', lista: '' },
    });
  const subir = (i: number) => campos.splice(i - 1, 2, campos[i]!, campos[i - 1]!);
  const enviar = () =>
    $state.snapshot(campos).map(({ n: _, lista, ...x }) => ({ ...(void _, x), opciones: lista.split('\n') }));

  /** Si algún dato ya puesto dejaría de pedirse, primero se enseña a cuántas máquinas afecta. */
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const params = { clase };
      if (impacto === null) {
        impacto = await api('POST', '/api/plantillas-tecnicas/{clase}/impacto', { params, body: { campos: enviar() } });
        if (impacto.some((x) => x.maquinas)) return;
      }
      await api('PUT', '/api/plantillas-tecnicas/{clase}', {
        params,
        body: { version: plantilla!.version, campos: enviar(), motivo: motivo.trim() },
      });
      avisos.ok('Guardado. Las máquinas de esta clase ya piden estos datos');
      await leer(clase);
    });
  }
  const afectados = $derived((impacto ?? []).filter((x) => x.maquinas));
</script>

<p><a href={resolve('/activos')}>← Máquinas</a></p>
<h1>Datos que se piden a cada clase</h1>
<p>Los datos técnicos que tiene que tener cada máquina de la clase. Si falta alguno, se puede trabajar igual.</p>
<p>
  <label>
    Clase
    <select bind:value={clase}>
      {#each clases as c (c.id)}<option value={c.id}>{c.nombre}</option>{/each}
    </select>
  </label>
</p>
{#if plantilla}
  <form onsubmit={guardar} oninput={() => (impacto = null)}>
    <div class="lista">
      {#each campos as x, i (x.n)}
        <fieldset disabled={!plantilla.puede_cambiar}>
          <legend class="solo-lector">{x.nombre || 'Dato nuevo'}</legend>
          <label class="nombre">Dato <input required maxlength="60" bind:value={x.nombre} /></label>
          <label>
            Qué es
            <select bind:value={x.tipo}>
              {#each Object.entries(TIPOS_CAMPO) as [v, n] (v)}<option value={v}>{n}</option>{/each}
            </select>
          </label>
          {#if x.tipo === 'numero'}
            <label>Unidad <input maxlength="15" bind:value={x.unidad} /></label>
            <label>Mínimo <input type="number" step="any" bind:value={x.minimo} /></label>
            <label>Máximo <input type="number" step="any" bind:value={x.maximo} /></label>
            <label>Decimales <input type="number" min="0" max="4" step="1" bind:value={x.decimales} /></label>
          {:else if x.tipo === 'opcion'}
            <label class="ancho">
              Opciones, una por línea <textarea rows="3" required bind:value={x.lista}></textarea>
            </label>
          {/if}
          {#if plantilla.puede_cambiar}
            <div class="botones">
              <button
                class="btn sutil"
                type="button"
                disabled={i === 0}
                aria-label="Subir {x.nombre}"
                onclick={() => subir(i)}
              >
                Subir
              </button>
              <button
                class="btn sutil"
                type="button"
                aria-label="Quitar {x.nombre}"
                onclick={() => {
                  campos.splice(i, 1);
                  impacto = null;
                }}
              >
                Quitar
              </button>
            </div>
          {/if}
        </fieldset>
      {/each}
    </div>
    {#if plantilla.puede_cambiar}
      <p><button class="btn" type="button" onclick={anadir}>Añadir un dato</button></p>
      <label class="motivo">Por qué se cambia <input required maxlength="300" bind:value={motivo} /></label>
      {#if afectados.length}
        <div class="panel" role="status">
          <p>Esto ya está puesto en alguna máquina y dejaría de pedirse así:</p>
          <ul>
            {#each afectados as x (x.nombre)}
              <li>
                {x.nombre}: {x.maquinas === 1 ? 'una máquina' : `${x.maquinas} máquinas`}{x.cambia
                  ? ', y habría que ponerlo otra vez'
                  : ''}
              </li>
            {/each}
          </ul>
          <p>No se borra: queda en la ficha como dato que ya no se pide.</p>
        </div>
      {/if}
      <button class="btn primario" disabled={form.ocupado}>
        {afectados.length ? 'Guardar igualmente' : 'Guardar'}
      </button>
    {:else}<p class="muted">Los cambia quien administra la organización.</p>{/if}
  </form>
{/if}
{#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

<style>
  fieldset {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 1.4fr) repeat(4, minmax(0, 1fr)) auto;
    align-items: end;
    gap: 8px 12px;
    border: 0;
    border-bottom: 1px solid var(--border);
    margin: 0;
    padding: 10px 0;
    min-width: 0;
  }
  label {
    display: grid;
    gap: 4px;
    font-size: 13px;
    color: var(--muted);
    min-width: 0;
  }
  fieldset :is(input, select, textarea) {
    width: 100%;
    min-width: 0;
  }
  .ancho {
    grid-column: span 4;
  }
  .botones {
    display: flex;
    grid-column: -2;
  }
  .motivo {
    max-width: 520px;
    margin: 16px 0;
  }
  .solo-lector {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  @media (max-width: 900px) {
    fieldset {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .nombre,
    .ancho,
    .botones {
      grid-column: 1 / -1;
    }
  }
</style>
