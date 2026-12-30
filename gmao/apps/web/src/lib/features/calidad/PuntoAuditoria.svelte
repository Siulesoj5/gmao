<script lang="ts">
  import { untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { type FichaAuditoria, type PuntoAuditoria, RESULTADOS } from './auditorias.ts';

  /** Una pregunta de la auditoría: qué se vio, cómo está y lo que hay que hacer con ello. */
  let { ficha, punto, alCambiar }: { ficha: FichaAuditoria; punto: PuntoAuditoria; alCambiar: () => Promise<void> } =
    $props();
  let abierto = $state<'contestar' | 'derivar' | null>(null);
  let resultado = $state(untrack(() => punto.resultado));
  let evidencia = $state(untrack(() => punto.evidencia));
  let reservado = $state(untrack(() => punto.reservado));
  let titulo = $state('');
  let responsable_id = $state(0);
  let fecha = $state('');
  const form = new EstadoForm();
  const params = $derived({ id: ficha.id, punto: punto.id });
  const personas = $derived(abierto === 'derivar' ? api('GET', '/api/asignables').catch(() => []) : null);
  const derivado = $derived(punto.no_conformidad_id !== null || punto.accion_id !== null);
  const sale = $derived(punto.resultado === 'no_conformidad' ? 'no conformidad' : 'acción');
  const sinCerrar = $derived(ficha.puede_auditar && ['en_curso', 'informe', 'seguimiento'].includes(ficha.estado));

  const guardar = (e: SubmitEvent) => {
    e.preventDefault();
    void form.run(async () => {
      const body = { resultado, evidencia: evidencia.trim(), reservado: reservado.trim() };
      await api('PUT', '/api/auditorias-calidad/{id}/puntos/{punto}', { params, body });
      abierto = null;
      await alCambiar();
    });
  };
  const derivar = (e: SubmitEvent) => {
    e.preventDefault();
    void form.run(async () => {
      const body = { titulo: titulo.trim(), responsable_id: responsable_id || null, fecha: fecha || null };
      await api('POST', '/api/auditorias-calidad/{id}/puntos/{punto}/derivar', { params, body });
      avisos.ok(sale === 'acción' ? 'Acción encargada' : 'No conformidad abierta');
      abierto = null;
      await alCambiar();
    });
  };
</script>

<li>
  <p>
    <strong>{punto.pregunta}</strong>
    {#if punto.resultado}
      <span class="chapa {RESULTADOS[punto.resultado].tono}">{RESULTADOS[punto.resultado].nombre}</span>
    {:else}<span class="chapa gris">Sin mirar</span>{/if}
  </p>
  {#if punto.requisito || punto.documento_id}
    <p class="muted">
      {punto.requisito}
      {#if punto.documento_id}
        <a href={resolve('/documentos/[id]', { id: String(punto.documento_id) })}>{punto.documento}</a>
      {/if}
    </p>
  {/if}
  {#if abierto !== 'contestar'}
    {#if punto.evidencia}<p class="texto">{punto.evidencia}</p>{/if}
    {#if punto.reservado}<p class="texto muted">Solo para el equipo: {punto.reservado}</p>{/if}
  {/if}
  {#if derivado}
    <p>
      {#if punto.no_conformidad_id}
        <a href={resolve('/no-conformidades/[id]', { id: String(punto.no_conformidad_id) })}>
          No conformidad {punto.no_conformidad_id}
        </a>
      {:else}<a href="{resolve('/mejora')}?pestana=acciones">Acción encargada</a>{/if}
      <span class="chapa {punto.pendiente ? 'aviso' : 'bien'}">{punto.pendiente ? 'Sin resolver' : 'Resuelta'}</span>
    </p>
  {/if}

  {#if abierto === 'contestar'}
    <form onsubmit={guardar}>
      <fieldset disabled={derivado}>
        <legend>Cómo está</legend>
        <div>
          {#each Object.entries(RESULTADOS) as [v, r] (v)}
            <label><input type="radio" required value={v} bind:group={resultado} /> {r.nombre}</label>
          {/each}
        </div>
      </fieldset>
      <label class="arriba">
        Qué se vio
        <textarea
          required={resultado !== 'no_aplica'}
          maxlength="2000"
          placeholder="Lo que se comprobó: qué piezas, qué papeles, cuántos"
          bind:value={evidencia}></textarea>
      </label>
      {#if ficha.es_auditor}
        <label class="arriba">
          Notas solo para el equipo
          <textarea maxlength="2000" placeholder="Con quién se habló y qué contó" bind:value={reservado}></textarea>
        </label>
      {/if}
      {@render botones('Guardar')}
    </form>
  {:else if abierto === 'derivar'}
    <form onsubmit={derivar}>
      <label class="arriba">
        {sale === 'acción' ? 'Qué hay que hacer' : 'Qué está mal, en una línea'}
        <input required maxlength="160" bind:value={titulo} />
      </label>
      <label class="arriba">
        Quién la lleva
        <select bind:value={responsable_id}>
          <option value={0}>Nadie todavía</option>
          {#await personas then l}{#each l ?? [] as p (p.id)}<option value={p.id}>{p.nombre}</option>{/each}{/await}
        </select>
      </label>
      <label class="arriba">Antes del <CampoFecha bind:value={fecha} /></label>
      {@render botones(sale === 'acción' ? 'Encargar' : 'Abrir')}
    </form>
  {:else}
    <div class="fila">
      {#if ficha.puede_auditar && ficha.estado === 'en_curso'}
        <button class="btn" type="button" onclick={() => (abierto = 'contestar')}>
          {punto.resultado ? 'Cambiar' : 'Contestar'}
        </button>
      {/if}
      {#if sinCerrar && !derivado && punto.resultado && !['conforme', 'no_aplica'].includes(punto.resultado)}
        <button
          class="btn"
          class:primario={sale !== 'acción'}
          type="button"
          onclick={() => ([abierto, titulo] = ['derivar', ''])}
        >
          {sale === 'acción' ? 'Encargar una acción' : 'Abrir la no conformidad'}
        </button>
      {/if}
    </div>
  {/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
</li>

{#snippet botones(texto: string)}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>{texto}</button>
    <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Cancelar</button>
  </div>
{/snippet}

<style>
  li {
    padding: 12px 0;
    border-bottom: 1px solid var(--border);
  }
  p {
    margin: 0 0 6px;
  }
  .texto {
    white-space: pre-line;
  }
  form {
    display: grid;
    gap: 12px;
    max-width: 560px;
  }
  fieldset {
    border: 0;
    padding: 0;
    margin: 0;
    min-width: 0;
  }
  .arriba {
    display: grid;
    gap: 4px;
  }
</style>
