<script lang="ts">
  import { untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import ListaDatos, { aEditar, aEnviar, type DatoEditado } from '#lib/features/activos/ListaDatos.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Qué datos técnicos se piden a cada clase de máquina. Se guarda por versiones y no borra nada de lo ya puesto. */
  type Plantilla = Respuesta<'/api/plantillas-tecnicas/{clase}'>;
  let clase = $state(Number(page.url.searchParams.get('clase')) || 0);
  let clases = $state.raw<{ id: number; nombre: string }[]>([]);
  let plantilla = $state<Plantilla | null>(null);
  let campos = $state<DatoEditado[]>([]);
  let motivo = $state('');
  let impacto = $state.raw<{ nombre: string; cambia: boolean; maquinas: number }[] | null>(null);
  const form = new EstadoForm();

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
    campos = aEditar(p.campos);
    motivo = '';
    impacto = null;
  }
  $effect(() => {
    const id = clase;
    if (id) untrack(() => void form.run(() => leer(id)));
  });

  const enviar = () => aEnviar($state.snapshot(campos));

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
    <ListaDatos bind:campos puedeCambiar={plantilla.puede_cambiar} alCambiar={() => (impacto = null)} />
    {#if plantilla.puede_cambiar}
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
  label {
    display: grid;
    gap: 4px;
    font-size: 13px;
    color: var(--muted);
    min-width: 0;
  }
  .motivo {
    max-width: 520px;
    margin: 16px 0;
  }
</style>
