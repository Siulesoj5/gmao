<script lang="ts">
  import { untrack } from 'svelte';
  import { api } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import type { Accion } from './vista.ts';

  /** Lo que se hace para que no se repita: quién, para cuándo y cómo se sabrá si ha funcionado. */
  let {
    acciones,
    de,
    abierto,
    puede,
    alCambiar,
  }: {
    acciones: readonly Accion[];
    /** De qué son: una no conformidad, un proyecto, un fallo posible o una autoevaluación. */
    de:
      | { no_conformidad_id: number }
      | { proyecto_id: number }
      | { amfe_fila_id: number }
      | { autoevaluacion_id: number }
      | { sgc_riesgo_id: number }
      | { sgc_revision_id: number }
      | { externalizacion_id: number };
    abierto: boolean;
    puede: boolean;
    alCambiar: () => void;
  } = $props();
  const pideCriterio = untrack(() => 'no_conformidad_id' in de);
  const sesion = leerSesion();
  const yo = sesion.yo!.id;
  const hoy = fechaLocal();
  let nueva = $state(false);
  let alargando = $state<Accion | null>(null);
  let titulo = $state('');
  let criterio = $state('');
  let responsable_id = $state(0);
  let fecha_limite = $state('');
  let motivo = $state('');
  const personas = untrack(() => puede) ? api('GET', '/api/asignables') : null;
  const form = new EstadoForm();

  const hacer = (que: () => Promise<unknown>, texto: string) =>
    form.run(async () => {
      await que();
      avisos.ok(texto);
      [nueva, alargando, titulo, criterio] = [false, null, '', ''];
      alCambiar();
    });
  const cambiar = (a: Accion, body: Partial<Pick<Accion, 'estado' | 'eficacia'>>) =>
    hacer(() => api('PUT', '/api/acciones/{id}', { params: { id: a.id }, body }), 'Guardado');
  function encargar(e: SubmitEvent) {
    e.preventDefault();
    void hacer(
      () =>
        api('POST', '/api/acciones', {
          body: {
            ...{ ...de, titulo: titulo.trim(), criterio: criterio.trim() },
            ...{ responsable_id: responsable_id || null, fecha_limite: fecha_limite || null },
          },
        }),
      'Acción encargada',
    );
  }
  function alargar(e: SubmitEvent) {
    e.preventDefault();
    void hacer(
      () =>
        api('PUT', '/api/acciones/{id}', {
          params: { id: alargando!.id },
          body: { fecha_limite: fecha_limite || null, prorroga_motivo: motivo.trim() },
        }),
      'Plazo cambiado',
    );
  }
</script>

{#each acciones as a (a.id)}
  {@const viva = a.estado === 'pendiente' || a.estado === 'en_curso'}
  <div class="accion" class:quitada={a.estado === 'descartada'}>
    <p>
      <strong>{a.titulo}</strong>
      {#if a.eficacia === 'eficaz'}<span class="chapa bien">Ha funcionado</span>
      {:else if a.eficacia === 'no_eficaz'}<span class="chapa alerta">No ha funcionado</span>
      {:else if a.estado === 'hecha'}<span class="chapa violeta">Hecha, falta comprobar</span>
      {:else if a.estado === 'descartada'}<span class="chapa gris">Descartada</span>
      {:else if a.fecha_limite && a.fecha_limite < hoy}<span class="chapa alerta">Vencida</span>
      {:else}<span class="chapa">Pendiente</span>{/if}
    </p>
    <p class="muted">
      {a.responsable ?? 'Sin responsable'}{a.fecha_limite
        ? ` · antes del ${fecha(a.fecha_limite)}`
        : ''}{a.fecha_original ? ` (al principio, el ${fecha(a.fecha_original)}: ${a.prorroga_motivo})` : ''}
    </p>
    {#if a.criterio}<p>Se sabrá si funciona así: {a.criterio}</p>{/if}
    {#if abierto}
      <div class="fila">
        {#if viva && (puede || a.responsable_id === yo)}
          <button class="btn" type="button" disabled={form.ocupado} onclick={() => cambiar(a, { estado: 'hecha' })}>
            Ya está hecha
          </button>
        {/if}
        {#if viva && puede}
          <button
            class="btn sutil"
            type="button"
            onclick={() => ([alargando, nueva, fecha_limite, motivo] = [a, false, a.fecha_limite ?? '', ''])}
          >
            Cambiar el plazo
          </button>
          <button
            class="btn sutil"
            type="button"
            disabled={form.ocupado}
            onclick={() => cambiar(a, { estado: 'descartada' })}
          >
            Descartar
          </button>
        {/if}
        {#if a.estado === 'hecha' && !a.eficacia}
          {#if puede && a.responsable_id !== yo}
            <span>¿Ha funcionado?</span>
            <button
              class="btn"
              type="button"
              disabled={form.ocupado}
              onclick={() => cambiar(a, { eficacia: 'eficaz' })}
            >
              Sí
            </button>
            <button
              class="btn"
              type="button"
              disabled={form.ocupado}
              onclick={() => cambiar(a, { eficacia: 'no_eficaz' })}
            >
              No, se repite
            </button>
          {:else}<span class="muted">Si ha funcionado lo tiene que decir otra persona.</span>{/if}
        {/if}
      </div>
    {/if}
  </div>
{:else}
  <p class="muted">Todavía ninguna.</p>
{/each}
{#if form.error}<p class="error" role="alert">{form.error}</p>{/if}

{#if alargando}
  <form onsubmit={alargar}>
    <h3>Plazo de «{alargando.titulo}»</h3>
    <label>Fecha límite <CampoFecha bind:value={fecha_limite} /></label>
    <label>Por qué se cambia <input required maxlength="300" bind:value={motivo} /></label>
    {@render botones('Guardar', () => (alargando = null))}
  </form>
{:else if nueva}
  <form onsubmit={encargar}>
    <label>Qué hay que hacer <input required maxlength="200" bind:value={titulo} /></label>
    <label>
      Cómo se sabrá si funciona
      <input required={pideCriterio} maxlength="500" placeholder="Tres meses sin que se repita" bind:value={criterio} />
    </label>
    <label>
      Quién
      <select bind:value={responsable_id}>
        <option value={0}>Nadie todavía</option>
        {#await personas then l}{#each l ?? [] as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
      </select>
    </label>
    <label>Antes del <CampoFecha bind:value={fecha_limite} /></label>
    {@render botones('Encargar', () => (nueva = false))}
  </form>
{:else if abierto && puede}
  <button class="btn" type="button" onclick={() => ([nueva, fecha_limite] = [true, ''])}>Encargar una acción</button>
{/if}

{#snippet botones(texto: string, cerrar: () => void)}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>{texto}</button>
    <button class="btn sutil" type="button" onclick={cerrar}>Cancelar</button>
  </div>
{/snippet}

<style>
  .accion {
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
    margin-bottom: 10px;
  }
  .accion p {
    margin: 0 0 6px;
  }
  .quitada {
    color: var(--muted);
  }
  form {
    display: grid;
    gap: 12px;
    max-width: 560px;
    margin-top: 12px;
  }
  form label {
    display: grid;
    gap: 4px;
  }
  h3 {
    margin: 0;
  }
</style>
