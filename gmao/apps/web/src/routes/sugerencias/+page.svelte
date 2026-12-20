<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { CATEGORIAS, ESTADOS, type Categoria, type EstadoSugerencia } from '#lib/features/sugerencias/etiquetas.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /**
   * Buzón de sugerencias: cualquiera propone una mejora; quien gestiona la estudia, la contesta y, si sale adelante,
   * la convierte en una orden de mejora. Las anónimas no guardan quién las envió.
   */
  const sesion = leerSesion();
  const gestiona = sesion.puede('sugerencias.gestionar');
  type Sugerencia = Respuesta<'/api/sugerencias'>[number];

  let lista = $state(api('GET', '/api/sugerencias'));
  const maquinas = api('GET', '/api/activos').catch(() => []);
  let filtro = $state<EstadoSugerencia | ''>('');
  const recargar = () => (lista = api('GET', '/api/sugerencias'));

  let categoria = $state<Categoria>('mejora');
  let texto = $state('');
  let activo = $state('');
  let anonima = $state(false);
  const form = new EstadoForm();

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/sugerencias', {
        body: { categoria, texto: texto.trim(), activo_id: activo ? Number(activo) : null, anonima },
      });
      texto = '';
      activo = '';
      anonima = false;
      avisos.ok('Sugerencia enviada. Gracias.');
      recargar();
    });
  }

  let respuestas = $state<Record<number, string>>({});
  let estados = $state<Record<number, EstadoSugerencia>>({});
  const cambiada = (s: Sugerencia) =>
    (estados[s.id] ?? s.estado) !== s.estado || (respuestas[s.id] ?? s.respuesta) !== s.respuesta;
  async function guardar(s: Sugerencia, estado: EstadoSugerencia) {
    try {
      await api('PUT', '/api/sugerencias/{id}', {
        params: { id: s.id },
        body: { estado, respuesta: respuestas[s.id] ?? s.respuesta },
      });
      avisos.ok('Guardado');
      recargar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
  async function aOrden(s: Sugerencia) {
    try {
      const o = await api('POST', '/api/sugerencias/{id}/orden', { params: { id: s.id }, body: {} });
      await goto(resolve('/ordenes/[id]', { id: String(o.id) }));
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
</script>

<h1>Buzón de sugerencias</h1>

{#if sesion.puede('sugerencias.enviar')}
  <form class="formulario" onsubmit={enviar}>
    <h2>Proponer una mejora</h2>
    <div class="fila">
      <label class="campo">
        <span>Tipo</span>
        <select bind:value={categoria}>
          {#each Object.entries(CATEGORIAS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
        </select>
      </label>
      <label class="campo">
        <span>Máquina (si es de una)</span>
        <select bind:value={activo}>
          <option value="">Ninguna en concreto</option>
          {#await maquinas then ms}
            {#each ms as m (m.id)}<option value={String(m.id)}>{m.codigo} · {m.nombre}</option>{/each}
          {/await}
        </select>
      </label>
    </div>
    <label class="campo">
      <span>Qué propones</span>
      <textarea rows="3" maxlength="2000" required bind:value={texto}></textarea>
    </label>
    <label class="fila">
      <input type="checkbox" bind:checked={anonima} />
      <span>Enviarla sin mi nombre (luego no podré seguirla aquí)</span>
    </label>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div><button class="btn primario" disabled={form.ocupado}>Enviar</button></div>
  </form>
{/if}

<h2>{gestiona ? 'Todas las sugerencias' : 'Mis sugerencias'}</h2>
<div class="pestanas" role="group" aria-label="Estado">
  <button type="button" aria-pressed={filtro === ''} onclick={() => (filtro = '')}>Todas</button>
  {#each Object.entries(ESTADOS) as [v, n] (v)}
    <button type="button" aria-pressed={filtro === v} onclick={() => (filtro = v as EstadoSugerencia)}>{n}</button>
  {/each}
</div>
<Cargando promesa={lista}>
  {#snippet children(todas)}
    {@const visibles = todas.filter((s) => !filtro || s.estado === filtro)}
    {#each visibles as s (s.id)}
      <article class="sugerencia">
        <div class="fila">
          <strong>{CATEGORIAS[s.categoria]}</strong>
          <span
            class="chapa"
            class:bien={s.estado === 'hecha' || s.estado === 'aceptada'}
            class:alerta={s.estado === 'nueva'}
          >
            {ESTADOS[s.estado]}
          </span>
          <span class="muted">
            {fechaHora(s.creado)} · {s.anonima ? 'Anónima' : (s.autor ?? '—')}
            {#if s.activo_codigo}· {s.activo_codigo} {s.activo_nombre}{/if}
          </span>
          {#if s.orden_id}
            <a href={resolve('/ordenes/[id]', { id: String(s.orden_id) })}>Orden {s.orden_id}</a>
          {/if}
        </div>
        <p>{s.texto}</p>
        {#if s.respuesta && !gestiona}
          <p class="respuesta">
            <strong>Respuesta{s.respondida_por ? ` de ${s.respondida_por}` : ''}:</strong>
            {s.respuesta}
          </p>
        {/if}
        {#if gestiona}
          <div class="gestion">
            <label class="campo respuesta-campo">
              <span>Respuesta</span>
              <textarea
                rows="2"
                value={respuestas[s.id] ?? s.respuesta}
                oninput={(e) => (respuestas[s.id] = e.currentTarget.value)}></textarea>
            </label>
            <label class="campo">
              <span>Estado</span>
              <select
                value={estados[s.id] ?? s.estado}
                onchange={(e) => (estados[s.id] = e.currentTarget.value as EstadoSugerencia)}
              >
                {#each Object.entries(ESTADOS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
              </select>
            </label>
          </div>
          <div class="fila">
            <button
              class="btn"
              type="button"
              disabled={!cambiada(s)}
              onclick={() => guardar(s, estados[s.id] ?? s.estado)}
            >
              Guardar
            </button>
            {#if !s.orden_id && s.estado !== 'rechazada' && s.estado !== 'hecha' && sesion.puede('ordenes.planificar')}
              <button
                class="btn primario"
                type="button"
                disabled={!s.activo_id}
                title={s.activo_id ? '' : 'No dice de qué máquina es'}
                onclick={() => aOrden(s)}
              >
                Crear orden de mejora
              </button>
            {/if}
          </div>
        {/if}
      </article>
    {:else}
      <p class="muted">No hay sugerencias{filtro ? ' en ese estado' : ' todavía'}.</p>
    {/each}
  {/snippet}
</Cargando>

<style>
  .sugerencia {
    border-bottom: 1px solid var(--border);
    padding: 12px 0;
  }
  .sugerencia p {
    margin: 6px 0;
  }
  .respuesta {
    padding-left: 12px;
    border-left: 3px solid var(--accent);
  }
  textarea {
    width: 100%;
  }
  /* Respuesta y estado en una línea; en pantallas estrechas, uno debajo de otro. */
  .gestion {
    display: grid;
    grid-template-columns: 1fr minmax(140px, 180px);
    gap: 12px 16px;
    align-items: end;
    margin: 8px 0;
  }
  @media (max-width: 720px) {
    .gestion {
      grid-template-columns: 1fr;
    }
  }
</style>
