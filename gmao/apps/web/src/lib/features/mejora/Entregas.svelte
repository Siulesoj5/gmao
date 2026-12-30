<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { FASES, type FichaProyecto } from './proyectos.ts';

  /** Lo que pide la organización en esta fase, y lo entregado en esta vuelta. */
  let { proyecto: x, alCambiar }: { proyecto: FichaProyecto; alCambiar: () => void } = $props();
  let abierta = $state<number | null>(null);
  let nota = $state('');
  const form = new EstadoForm();
  const puede = $derived(x.estado === 'abierto' && x.puede_llevar);
  const hacer = (que: () => Promise<unknown>) =>
    form.run(async () => {
      await que();
      [abierta, nota] = [null, ''];
      alCambiar();
    });
</script>

{#if x.entregas.length}
  <h2>Lo que se pide en cada fase</h2>
  {#each x.entregas as e (e.requisito_id)}
    <div class="linea">
      <span>
        <strong>{e.texto}</strong>
        <span class="chapa {e.id ? 'bien' : 'aviso'}">{e.id ? 'Entregado' : 'Falta'}</span>
        <span class="muted">{FASES[e.fase].nombre}</span>
      </span>
      {#if e.id}
        <span>{e.nota} <span class="muted">{e.usuario ?? '—'}, {fechaHora(e.creado!)}</span></span>
      {/if}
      {#if puede && e.id && e.fase === x.fase}
        <button
          class="btn sutil"
          type="button"
          disabled={form.ocupado}
          onclick={() =>
            void hacer(() =>
              api('DELETE', '/api/proyectos/{id}/entregas/{entrega}', { params: { id: x.id, entrega: e.id! } }),
            )}
        >
          Quitar
        </button>
      {:else if puede && !e.id && abierta === e.requisito_id}
        <form
          onsubmit={(ev) => {
            ev.preventDefault();
            void hacer(() =>
              api('POST', '/api/proyectos/{id}/entregas', {
                params: { id: x.id },
                body: { requisito_id: e.requisito_id, nota: nota.trim() },
              }),
            );
          }}
        >
          <label>
            Qué se entrega o dónde está
            <input required maxlength="500" placeholder="Está en las fotos de abajo" bind:value={nota} />
          </label>
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Guardar</button>
            <button class="btn sutil" type="button" onclick={() => (abierta = null)}>Cancelar</button>
          </div>
        </form>
      {:else if puede && !e.id}
        <button class="btn" type="button" onclick={() => ([abierta, nota] = [e.requisito_id, ''])}>Ya está</button>
      {/if}
    </div>
  {/each}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
{/if}

<style>
  .linea {
    display: grid;
    gap: 6px;
    justify-items: start;
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
  }
  form,
  label {
    display: grid;
    gap: 8px;
  }
</style>
