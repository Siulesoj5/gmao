<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import type { Parada } from './vista.ts';

  /** Acordar la parada, llevar sus días a las órdenes, guardar fechas nuevas y darla por terminada. */
  let { parada, alCambiar }: { parada: Parada; alCambiar: () => void } = $props();
  type Que = 'acordada' | 'terminada' | 'cancelada' | 'propuesta' | 'base';
  let que = $state<Que | null>(null);
  let nota = $state('');
  let real_desde = $state('');
  let real_hasta = $state('');
  const form = new EstadoForm();
  const params = $derived({ id: parada.id });
  const faltan = $derived(parada.trabajos.filter((t) => !t.real_fin).length);
  const PIDE: Record<Que, string> = {
    acordada: 'Con quién se ha acordado',
    terminada: 'Cómo ha ido',
    cancelada: 'Por qué se cancela',
    propuesta: 'Por qué vuelve a ser una propuesta',
    base: 'Por qué cambia el plan',
  };
  function abrir(q: Que) {
    [que, nota, real_desde, real_hasta] = [q, '', parada.desde, parada.hasta];
    form.error = '';
  }
  const hacer = (f: () => Promise<unknown>, dicho: (r: unknown) => string) =>
    form.run(async () => {
      const r = await f();
      avisos.ok(dicho(r));
      que = null;
      alCambiar();
    });
  function enviar(e: SubmitEvent) {
    e.preventDefault();
    const q = que;
    if (!q) return;
    const texto = nota.trim();
    void hacer(
      () =>
        q === 'base'
          ? api('POST', '/api/paradas/{id}/bases', { params, body: { motivo: texto } })
          : api('POST', '/api/paradas/{id}/estado', {
              params,
              body: { estado: q, nota: texto, ...(q === 'terminada' ? { real_desde, real_hasta } : {}) },
            }),
      () => 'Hecho',
    );
  }
  const programar = () =>
    hacer(
      () => api('POST', '/api/paradas/{id}/programar', { params }),
      (r) => {
        const { ordenes } = r as { ordenes: number };
        return ordenes === 1 ? 'Una orden tiene ya su día' : `${ordenes} órdenes tienen ya su día`;
      },
    );
</script>

{#if que}
  <form class="formulario panel" onsubmit={enviar}>
    {#if que === 'terminada'}
      <div class="fila">
        <label class="campo">Empezó <CampoFecha required bind:value={real_desde} /></label>
        <label class="campo">Acabó <CampoFecha required min={real_desde} bind:value={real_hasta} /></label>
      </div>
      {#if faltan}<p>
          Quedan {faltan} trabajos sin hacer. Di qué se hace con ellos: sus órdenes siguen abiertas.
        </p>{/if}
    {/if}
    <label class="campo">
      {PIDE[que]}
      <textarea
        rows="2"
        maxlength={que === 'acordada' ? 200 : 1000}
        required={que !== 'terminada' || faltan > 0}
        bind:value={nota}></textarea>
    </label>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <div class="fila">
      <button class="btn primario" disabled={form.ocupado}>Guardar</button>
      <button class="btn" type="button" onclick={() => (que = null)}>Cancelar</button>
    </div>
  </form>
{:else}
  <div class="fila">
    {#if parada.estado === 'propuesta'}
      <button class="btn primario" type="button" disabled={!parada.trabajos.length} onclick={() => abrir('acordada')}>
        Ya está acordada
      </button>
      <button class="btn sutil" type="button" onclick={() => abrir('cancelada')}>No se va a hacer</button>
    {:else if parada.estado === 'acordada'}
      {#if parada.trabajos.some((t) => t.orden_estado === 'pendiente' || t.orden_estado === 'asignada')}
        <button class="btn" type="button" disabled={form.ocupado} onclick={() => void programar()}>
          Poner estos días en las órdenes
        </button>
      {/if}
      <button class="btn" type="button" onclick={() => abrir('base')}>Acordar fechas nuevas</button>
      <button class="btn" type="button" onclick={() => abrir('terminada')}>Ha terminado</button>
      <button class="btn sutil" type="button" onclick={() => abrir('cancelada')}>Cancelar la parada</button>
    {/if}
  </div>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
{/if}

<style>
  form {
    max-width: 640px;
  }
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
</style>
