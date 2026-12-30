<script lang="ts">
  import { untrack } from 'svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api, type Respuesta } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { comoVa } from './controles.ts';

  /** Los controles que tocan en una orden o en algo que ha llegado, y desde aquí se empiezan. */
  let { orden = 0, revision = 0, cerrada = false }: { orden?: number; revision?: number; cerrada?: boolean } = $props();
  const sesion = leerSesion();
  const ve = sesion.tieneModulo('mejora') && (sesion.puede('ordenes.ver_todas') || sesion.puede('almacen.gestionar'));
  const mide =
    sesion.puede('ordenes.ejecutar') || sesion.puede('ordenes.planificar') || sesion.puede('almacen.gestionar');
  const de = untrack(() => (orden ? { orden_id: orden } : { revision_id: revision }));
  const lista = ve ? api('GET', '/api/controles/de', { query: de }) : null;
  let abierto = $state.raw<Respuesta<'/api/controles/de'>[number] | null>(null);
  let cantidad = $state<number | null>(1);
  let lote = $state('');
  let motivo = $state('');
  const form = new EstadoForm();
  function empezar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const { id } = await api('POST', '/api/controles', {
        body: { ...de, plan_id: abierto!.plan_id, lote, motivo, ...(orden ? { cantidad } : {}) },
      });
      await goto(resolve('/controles/[id]', { id: String(id) }));
    });
  }
  const repetir = (x: { estado: string | null }) => x.estado === 'decidido';
</script>

{#await lista then l}
  {#if l?.length}
    {#if orden}<h2>Controles de calidad</h2>{/if}
    <ul>
      {#each l as x (x.plan_id)}
        <li>
          {#if x.control_id && x.estado}
            {@const va = comoVa({ estado: x.estado, decision: x.decision })}
            <a href={resolve('/controles/[id]', { id: String(x.control_id) })}>{x.nombre}</a>
            <span class="chapa {va.tono}">{va.nombre}</span>
          {:else}
            {x.nombre}
            {#if x.obligatorio}<span class="chapa aviso">Falta y es obligatorio</span>
            {:else}<span class="chapa gris">Sin hacer</span>{/if}
          {/if}
          {#if !cerrada && x.vale && mide && abierto !== x && (!x.control_id || (repetir(x) && sesion.puede('ordenes.planificar')))}
            <button class="btn" class:sutil={repetir(x)} type="button" onclick={() => (abierto = x)}>
              {repetir(x) ? 'Repetir' : 'Empezar'}
            </button>
          {/if}
          {#if abierto === x}
            <form onsubmit={empezar}>
              {#if orden}
                <label>
                  Cuántas piezas hay <input type="number" min="1" step="1" required bind:value={cantidad} />
                </label>
              {/if}
              <label>Lote o número de serie, si lo tiene <input maxlength="120" bind:value={lote} /></label>
              {#if repetir(x)}
                <label>Por qué se repite <input required maxlength="500" bind:value={motivo} /></label>
              {/if}
              {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
              <div class="fila">
                <button class="btn primario" disabled={form.ocupado}>Empezar a medir</button>
                <button class="btn sutil" type="button" onclick={() => (abierto = null)}>Cancelar</button>
              </div>
            </form>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
{:catch e}<p class="error">{e instanceof Error ? e.message : 'No se han podido leer los controles'}</p>{/await}

<style>
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  li {
    padding: 6px 0;
  }
  form {
    display: grid;
    gap: 10px;
    max-width: 420px;
    margin-top: 10px;
  }
  label {
    display: grid;
    gap: 4px;
  }
</style>
