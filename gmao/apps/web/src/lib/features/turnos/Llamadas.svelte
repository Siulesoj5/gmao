<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import { fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Las veces que se ha llamado a quien estaba de guardia. */
  let {
    lista,
    conNombre = false,
    alCambiar,
  }: {
    lista: Respuesta<'/api/turnos/descansos'>['llamadas'];
    conNombre?: boolean;
    alCambiar: () => void;
  } = $props();
  async function quitar(id: number) {
    try {
      await api('DELETE', '/api/turnos/llamadas/{id}', { params: { id } });
      avisos.ok('Quitado');
      alCambiar();
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
</script>

<ul>
  {#each lista as l (l.id)}
    <li>
      <span>
        {#if conNombre}<strong>{l.persona}</strong>,{/if}
        {fecha(l.dia)}, de {l.de} a {l.a}: {l.motivo}
        {#if l.orden_id}
          <a href={resolve('/ordenes/[id]', { id: String(l.orden_id) })}>Orden {l.orden_id}</a>
        {/if}
      </span>
      <button
        class="btn sutil"
        type="button"
        aria-label="Quitar la llamada del {fecha(l.dia)} a las {l.de}"
        onclick={() => void quitar(l.id)}
      >
        Quitar
      </button>
    </li>
  {/each}
</ul>

<style>
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
    max-width: 820px;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 8px 16px;
    padding: 6px 0;
  }
</style>
