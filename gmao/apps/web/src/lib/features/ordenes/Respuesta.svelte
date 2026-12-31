<script lang="ts">
  import { resolve } from '$app/paths';
  import { goto } from '$app/navigation';
  import { untrack } from 'svelte';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { fechaCorta, MOTIVOS_RECHAZO } from './etiquetas.ts';

  /** Lo que se le contesta a quien avisó: por qué no sigue, quién lo lleva ahora y si lo arreglado funciona. */
  let { orden, alCambiar }: { orden: Respuesta<'/api/ordenes/{id}'>; alCambiar: () => void } = $props();
  const sesion = leerSesion();
  // Quien lo usa lo monta de nuevo cuando cambia la orden.
  const params = untrack(() => ({ id: orden.id }));
  const datos = api('GET', '/api/ordenes/{id}/respuesta', { params }).catch(() => null);
  let mal = $state(false);
  let volver = $state(false);
  let texto = $state('');
  const form = new EstadoForm();

  const decir = (funciona: boolean) =>
    form.run(async () => {
      const { nueva } = await api('POST', '/api/ordenes/{id}/comprobacion', {
        ...{ params, body: { funciona, texto: texto.trim() } },
      });
      avisos.ok(funciona ? 'Gracias por decirlo' : 'Mantenimiento lo va a volver a mirar');
      if (nueva) await goto(resolve('/ordenes/[id]', { id: String(nueva) }));
      else alCambiar();
    });
  const recibir = () =>
    form.run(async () => {
      await api('POST', '/api/ordenes/{id}/recibir', { params });
      avisos.ok('Apuntado: lo llevas tú');
      alCambiar();
    });
  const recuperar = () =>
    form.run(async () => {
      await api('POST', '/api/ordenes/{id}/recuperar', { params, body: { comentario: texto.trim() } });
      avisos.ok('El aviso vuelve a estar sin aprobar');
      alCambiar();
    });
</script>

{#await datos then d}
  {#if d?.rechazo && orden.estado === 'cancelada'}
    {@const r = d.rechazo}
    <section class="panel">
      <p>
        <strong>{MOTIVOS_RECHAZO[r.motivo]}</strong>{r.motivo === 'otra_area'
          ? `: ${r.area}, ${r.persona ?? 'sin nadie'}. ${r.recibido ? `Lo lleva desde el ${fechaCorta(r.recibido)}.` : 'Todavía no lo ha recogido.'}`
          : '.'}
      </p>
      {#if d.puede_recibir}
        <button class="btn primario" type="button" disabled={form.ocupado} onclick={() => void recibir()}>
          Me encargo yo
        </button>
      {/if}
      {#if d.puede_recuperar}
        {#if volver}
          <form
            onsubmit={(e) => {
              e.preventDefault();
              void recuperar();
            }}
          >
            <input
              required
              maxlength="1000"
              aria-label="Por qué se vuelve a mirar"
              placeholder="Por qué se vuelve a mirar"
              bind:value={texto}
            />
            <button class="btn" disabled={form.ocupado}>Volver a mirarlo</button>
          </form>
        {:else}
          <button class="btn sutil" type="button" onclick={() => (volver = true)}>Volver a mirarlo</button>
        {/if}
      {/if}
    </section>
  {/if}
  {#if d && (d.puede_comprobar || d.comprobaciones.length)}
    {@const dicho = d.comprobaciones.findLast((x) => x.vale && x.usuario_id === sesion.yo?.id)}
    <section class="panel">
      <h2>¿Funciona?</h2>
      {#each d.comprobaciones as x (x.id)}
        <p class:muted={!x.vale}>
          <span class="chapa {!x.vale ? 'gris' : x.funciona ? 'bien' : 'alerta'}">
            {x.funciona ? 'Funciona' : 'Sigue mal'}
          </span>
          {x.usuario ?? 'Alguien'}, {fechaCorta(x.creado)}{x.vale ? '' : ', antes de volver a repararla'}.
          {x.texto}
        </p>
      {/each}
      {#if d.puede_comprobar}
        {#if mal}
          <form
            onsubmit={(e) => {
              e.preventDefault();
              void decir(false);
            }}
          >
            <textarea
              required
              rows="2"
              maxlength="1000"
              aria-label="Qué sigue pasando"
              placeholder="Qué sigue pasando"
              bind:value={texto}></textarea>
            <div class="fila">
              <button class="btn primario" disabled={form.ocupado}>Enviar</button>
              <button class="btn" type="button" onclick={() => (mal = false)}>Cancelar</button>
            </div>
          </form>
        {:else}
          <div class="fila">
            {#if !dicho?.funciona}
              <button class="btn primario" type="button" disabled={form.ocupado} onclick={() => void decir(true)}>
                Sí, funciona
              </button>
            {/if}
            <button class="btn" type="button" onclick={() => (mal = true)}>
              {dicho ? 'Decir que sigue mal' : 'No, sigue mal'}
            </button>
          </div>
        {/if}
      {/if}
    </section>
  {/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
{/await}

<style>
  section {
    max-width: 760px;
    margin: 16px 0;
  }
  form {
    display: grid;
    gap: 8px;
    justify-items: start;
  }
  textarea,
  input {
    width: 100%;
  }
  .fila {
    display: flex;
    gap: 10px;
  }
</style>
