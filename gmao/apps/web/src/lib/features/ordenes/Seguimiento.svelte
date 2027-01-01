<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { numero } from '#lib/ui/formato.ts';
  import { ESTADOS, fechaCorta, MOTIVOS_ESPERA } from './etiquetas.ts';

  /** Las esperas, los documentos con los que se trabajó y la orden que termina lo que quedó pendiente. */
  type Orden = Respuesta<'/api/ordenes/{id}'>;
  let { orden, planifica }: { orden: Orden; planifica: boolean } = $props();
  const params = $derived({ id: orden.id });
  const datos = $derived(api('GET', '/api/ordenes/{id}/seguimiento', { params }));
  const pendientes = $derived(orden.tareas.filter((t) => !t.resultado).length);
  let abierta = $state(false);
  let motivo = $state('');
  const form = new EstadoForm();

  function continuar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const { id } = await api('POST', '/api/ordenes/{id}/continuacion', { params, body: { motivo: motivo.trim() } });
      await goto(resolve('/ordenes/[id]', { id: String(id) }));
    });
  }
</script>

<Cargando promesa={datos}>
  {#snippet children(d)}
    {#if d.sigue_a}
      <p>
        Termina lo que quedó pendiente en la
        <a href={resolve('/ordenes/[id]', { id: String(d.sigue_a) })}>orden {d.sigue_a}</a>.
      </p>
    {/if}
    {#if d.sale_de}
      <p>
        Sale de la <a href={resolve('/ordenes/[id]', { id: String(d.sale_de.orden_id) })}>
          orden {d.sale_de.orden_id}
        </a>, en la que salió mal «{d.sale_de.texto}».
      </p>
    {/if}
    {#if d.siguen.length}
      <p>
        Lo pendiente sigue en:
        {#each d.siguen as x, i (x.id)}{i ? ', ' : ''}<a href={resolve('/ordenes/[id]', { id: String(x.id) })}>
            {x.id} · {x.titulo}
          </a>
          <span class="muted">({ESTADOS[x.estado].toLowerCase()})</span>{/each}
      </p>
    {/if}
    {#if d.esperas.length}
      <h2>Esperas</h2>
      <ul>
        {#each d.esperas as e (e.id)}
          <li>
            <strong>{e.motivo === 'otro' ? 'Otro motivo' : MOTIVOS_ESPERA[e.motivo]}</strong>:
            {e.hasta ? `${numero(e.horas, 1)} h` : 'sigue parado'}
            <span class="muted">desde el {fechaCorta(e.desde)}{e.usuario ? ` · ${e.usuario}` : ''}</span>
            {#if e.detalle}<div class="muted">«{e.detalle}»</div>{/if}
          </li>
        {/each}
      </ul>
    {/if}
    {#if d.documentos.length}
      <h2>Documentos con los que se trabajó</h2>
      <ul>
        {#each d.documentos as x (x.id)}
          <li>
            <a href={resolve('/documentos/[id]', { id: String(x.id) })}>{x.titulo}</a>, revisión {x.numero}
            {#if x.vigente === null}<span class="chapa alerta">Ya no vale</span>
            {:else if x.vigente !== x.numero}<span class="chapa aviso">Ahora vale la {x.vigente}</span>{/if}
          </li>
        {/each}
      </ul>
    {/if}
    {#if planifica && ['en_curso', 'en_espera'].includes(orden.estado)}
      {#if abierta}
        <form onsubmit={continuar}>
          <label>
            Qué queda y por qué
            <textarea required rows="2" maxlength="1000" bind:value={motivo}></textarea>
          </label>
          <p class="muted">
            Se crea otra orden{pendientes
              ? ` con ${pendientes === 1 ? 'la tarea' : `las ${pendientes} tareas`} sin marcar`
              : ''}, y esta se puede terminar.
            {#if orden.maquina_parada}Si la máquina sigue sin poder trabajar, no termines esta: ponla en espera.{/if}
          </p>
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Crear la otra orden</button>
            <button class="btn sutil" type="button" onclick={() => (abierta = false)}>Cancelar</button>
          </div>
        </form>
      {:else}
        <p>
          <button class="btn" type="button" onclick={() => (abierta = true)}>Dejar lo pendiente para otra orden</button>
        </p>
      {/if}
    {/if}
  {/snippet}
</Cargando>

<style>
  ul {
    display: grid;
    gap: 6px;
    padding-left: 18px;
  }
  form {
    display: grid;
    gap: 8px;
    max-width: 760px;
  }
  label {
    display: grid;
    gap: 4px;
  }
  textarea {
    width: 100%;
  }
</style>
