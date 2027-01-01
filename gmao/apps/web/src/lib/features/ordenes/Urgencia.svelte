<script lang="ts">
  import { untrack } from 'svelte';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { conFicha } from '#lib/features/usuarios/ficha-breve.svelte.ts';
  import { fechaCorta, REVISIONES_URGENCIA } from './etiquetas.ts';

  /** En una orden que se atendió antes de abrirla: qué pasó, cómo se trabajó y la revisión de otra persona. */
  let { orden, alCambiar }: { orden: Respuesta<'/api/ordenes/{id}'>; alCambiar: () => void } = $props();
  // Quien lo usa lo monta de nuevo cuando cambia la orden.
  const params = untrack(() => ({ id: orden.id }));
  const datos = untrack(() => orden.tipo === 'correctiva')
    ? api('GET', '/api/urgencias/{id}', { params }).catch(() => ({ urgencia: null }))
    : Promise.resolve({ urgencia: null });
  let resultado = $state<keyof typeof REVISIONES_URGENCIA | ''>('');
  let comentario = $state('');
  const form = new EstadoForm();

  function revisar(e: SubmitEvent) {
    e.preventDefault();
    if (!resultado) return;
    const body = { resultado, comentario: comentario.trim() };
    void form.run(async () => {
      await api('POST', '/api/urgencias/{id}/revision', { params, body });
      avisos.ok('Urgencia revisada');
      alCambiar();
    });
  }
</script>

{#await datos then { urgencia: u }}
  {#if u}
    <section class="panel">
      <h2>Urgencia atendida antes de abrir la orden</h2>
      {#if !u.segura || u.le_faltaba}
        <p>
          {#if !u.segura}<span class="chapa alerta">Se trabajó sin consignar o sin los EPI</span> {u.sin_seguridad}{/if}
          {#if u.le_faltaba}<span class="chapa alerta">A quien la atendió le faltaba: {u.le_faltaba}</span>{/if}
        </p>
      {/if}
      <p><strong>No podía esperar:</strong> {u.motivo}</p>
      <p><strong>Para que no hubiera peligro:</strong> {u.medidas}</p>
      <p class="muted">
        Del {fechaCorta(u.empezo)}{u.acabo ? ` al ${fechaCorta(u.acabo)}` : ''}. La apuntó
        <span {...conFicha(u.registrada_por, u.registra)}>{u.registra ?? 'alguien que ya no está'}</span>
        el {fechaCorta(u.registrada)}.
      </p>
      {#if u.resultado}
        <p>
          <span class="chapa {u.resultado === 'bien' ? 'bien' : 'aviso'}">{REVISIONES_URGENCIA[u.resultado]}</span>
          {u.comentario}
          <span class="muted">{u.revisa ?? ''} · {fechaCorta(u.revisada)}</span>
        </p>
      {:else if u.puede_revisar}
        <form onsubmit={revisar}>
          <label>
            Qué se ve al revisarla
            <select required bind:value={resultado}>
              <option value="" disabled>Elige…</option>
              {#each Object.entries(REVISIONES_URGENCIA) as [v, n] (v)}<option value={v}>{n}</option>{/each}
            </select>
          </label>
          <label>
            Qué se va a hacer
            <textarea
              rows="2"
              maxlength="1000"
              required={resultado !== 'bien' || !u.segura || Boolean(u.le_faltaba)}
              bind:value={comentario}></textarea>
          </label>
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
          <div><button class="btn primario" disabled={form.ocupado}>Guardar la revisión</button></div>
        </form>
      {:else}
        <p><span class="chapa aviso">Falta que la revise otra persona</span></p>
      {/if}
    </section>
  {/if}
{/await}

<style>
  section {
    display: grid;
    gap: 8px;
    margin: 16px 0;
  }
  h2 {
    margin: 0;
    font-size: 16px;
  }
  p {
    margin: 0;
  }
  form {
    display: grid;
    gap: 10px;
    max-width: 620px;
  }
  label {
    display: grid;
    gap: 4px;
  }
</style>
