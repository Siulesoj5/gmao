<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import { cifra } from '#lib/features/indicadores/catalogo.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { estadoObjetivo, type Objetivo, type Objetivos } from './vista.ts';

  /** Adónde se quiere llegar. Cómo va lo dice su indicador, nadie lo escribe. */
  let {
    datos,
    procesos,
    alCambiar,
  }: { datos: Objetivos; procesos: readonly { id: number; nombre: string }[]; alCambiar: () => void } = $props();
  const hoy = fechaLocal();
  const VACIO = {
    ...{ titulo: '', indicador: untrack(() => datos.indicadores[0]?.codigo ?? ''), meta: null as number | null },
    ...{ meses: 12, plazo: '', como: '', proceso_id: 0, responsable_id: 0 },
  };
  let abierto = $state<number | 'nuevo' | null>(null);
  let cerrando = $state<{ id: number; accion: 'terminar' | 'retirar' } | null>(null);
  let motivo = $state('');
  let e = $state({ ...VACIO });
  const elegido = $derived(datos.indicadores.find((d) => d.codigo === e.indicador));
  const personas = api('GET', '/api/asignables').catch(() => []);
  const form = new EstadoForm();
  const abrir = (x: Objetivo | null) => {
    e = x
      ? {
          ...{ titulo: x.titulo, indicador: x.indicador, meta: x.meta, meses: x.meses, plazo: x.plazo, como: x.como },
          ...{ proceso_id: x.proceso_id ?? 0, responsable_id: x.responsable_id ?? 0 },
        }
      : { ...VACIO };
    [abierto, cerrando, form.error] = [x?.id ?? 'nuevo', null, ''];
  };
  function guardar(ev: SubmitEvent) {
    ev.preventDefault();
    void form.run(async () => {
      const body = {
        ...{ ...$state.snapshot(e), meta: e.meta! },
        ...{ proceso_id: e.proceso_id || null, responsable_id: e.responsable_id || null },
      };
      if (typeof abierto === 'number')
        await api('PUT', '/api/sistema-calidad/objetivos/{id}', { params: { id: abierto }, body });
      else await api('POST', '/api/sistema-calidad/objetivos', { body });
      avisos.ok('Guardado');
      abierto = null;
      alCambiar();
    });
  }
  function cerrar(ev: SubmitEvent) {
    ev.preventDefault();
    void form.run(async () => {
      const { id, accion } = cerrando!;
      const r = await api('POST', '/api/sistema-calidad/objetivos/{id}/cerrar', {
        ...{ params: { id }, body: { accion, motivo: motivo.trim() } },
      });
      avisos.ok(
        { cumplido: 'Conseguido', no_cumplido: 'Apuntado que no se consiguió', retirado: 'Retirado' }[r.estado],
      );
      cerrando = null;
      alCambiar();
    });
  }
</script>

{#if abierto !== null}
  <form onsubmit={guardar}>
    <label>
      Qué se quiere conseguir
      <input required maxlength="160" placeholder="Que las averías se arreglen a tiempo" bind:value={e.titulo} />
    </label>
    <label>
      Con qué se mide
      <select required bind:value={e.indicador}>
        {#each datos.indicadores as d (d.codigo)}<option value={d.codigo}>{d.nombre}</option>{/each}
      </select>
      {#if elegido}<span class="muted">{elegido.formula}</span>{/if}
    </label>
    <label>
      {elegido?.sentido === 'baja' ? 'Que no pase de' : 'Que llegue por lo menos a'}{elegido?.unidad
        ? ` (${elegido.unidad})`
        : ''}
      <input type="number" step="any" min="0" required bind:value={e.meta} />
    </label>
    {#if elegido?.cuenta === 'periodo'}
      <label>
        Mirando
        <select bind:value={e.meses}>
          <option value={12}>Los últimos 12 meses</option>
          <option value={3}>Los últimos 3 meses</option>
        </select>
      </label>
    {/if}
    <label>Para cuándo <CampoFecha required bind:value={e.plazo} /></label>
    <label>Cómo se va a conseguir <textarea maxlength="1000" bind:value={e.como}></textarea></label>
    <label>
      En qué proceso
      <select bind:value={e.proceso_id}>
        <option value={0}>En ninguno en concreto</option>
        {#each procesos as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}
      </select>
    </label>
    <label>
      Quién lo lleva
      <select bind:value={e.responsable_id}>
        <option value={0}>Sin decidir</option>
        {#await personas then l}{#each l as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
      </select>
    </label>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Guardar</button>
      <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Cancelar</button>
    </div>
  </form>
{:else}
  {#if datos.puede && datos.indicadores.length}
    <p><button class="btn primario" type="button" onclick={() => abrir(null)}>Poner un objetivo</button></p>
  {/if}
  {#each datos.objetivos as x (x.id)}
    {@const va = estadoObjetivo(x, hoy)}
    <article>
      <h3>{x.titulo} <span class="chapa {va.tono}">{va.nombre}</span></h3>
      <p>
        {#if x.valor === null}
          No hay datos,
        {:else}
          {x.estado === 'abierto' ? 'Va por' : 'Se quedó en'} <strong>{cifra(x.valor, x)}</strong>
        {/if}
        y se {x.estado === 'abierto' ? 'quiere' : 'quería'}
        {x.sentido === 'baja' ? 'no pasar de' : 'llegar a'}
        <strong>{x.meta.toLocaleString('es-ES')}{x.unidad ? ` ${x.unidad}` : ''}</strong>
        antes del {fecha(x.plazo)}.
      </p>
      {#if x.nota}<p class="muted">{x.nota}.</p>{/if}
      <p class="muted">
        {[
          x.indicador_nombre,
          x.cuenta === 'periodo' && `en los últimos ${x.meses} meses`,
          x.proceso,
          x.responsable ? `lo lleva ${x.responsable}` : 'nadie lo lleva todavía',
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {#if x.como}<p class="texto">{x.como}</p>{/if}
      {#if x.motivo}<p class="texto">Al cerrarlo: {x.motivo}</p>{/if}
      {#if cerrando?.id === x.id}
        <form onsubmit={cerrar}>
          <label>
            {cerrando.accion === 'retirar'
              ? 'Por qué se retira'
              : x.llega
                ? 'Comentario, si hace falta'
                : 'Por qué no se ha llegado'}
            <textarea required={cerrando.accion === 'retirar' || !x.llega} maxlength="500" bind:value={motivo}
            ></textarea>
          </label>
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>
              {cerrando.accion === 'retirar' ? 'Retirarlo' : 'Terminarlo'}
            </button>
            <button class="btn sutil" type="button" onclick={() => (cerrando = null)}>Cancelar</button>
          </div>
        </form>
      {:else if datos.puede && x.estado === 'abierto'}
        <div class="fila">
          <button class="btn sutil" type="button" onclick={() => abrir(x)}>Cambiar</button>
          {#if x.llega !== null}
            <button
              class="btn sutil"
              type="button"
              onclick={() => ([cerrando, motivo, form.error] = [{ id: x.id, accion: 'terminar' }, '', ''])}
            >
              Terminarlo
            </button>
          {/if}
          <button
            class="btn sutil"
            type="button"
            onclick={() => ([cerrando, motivo, form.error] = [{ id: x.id, accion: 'retirar' }, '', ''])}
          >
            Retirarlo
          </button>
        </div>
      {/if}
    </article>
  {:else}
    <p class="muted">Todavía ninguno. Cada objetivo se une a un indicador, y así se ve solo cómo va.</p>
  {/each}
{/if}

<style>
  form {
    display: grid;
    gap: 12px;
    max-width: 560px;
  }
  label {
    display: grid;
    gap: 4px;
  }
  article {
    padding: 14px 0;
    border-bottom: 1px solid var(--border);
  }
  h3,
  article p {
    margin: 0 0 6px;
  }
  .texto {
    white-space: pre-line;
    max-width: 80ch;
  }
</style>
