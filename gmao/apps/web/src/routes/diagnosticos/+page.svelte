<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import FormDiagnostico from '#lib/features/diagnosticos/FormDiagnostico.svelte';
  import { RESULTADOS, type Tecnica, TECNICAS } from '#lib/features/diagnosticos/vista.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha } from '#lib/ui/formato.ts';

  /** Los informes de quienes miden vibraciones, temperaturas o aceites, y los que esperan una decisión. */
  const mide = leerSesion().puede('preventivo.medir');
  const activo_id = $derived(Number(page.url.searchParams.get('activo_id')) || undefined);
  let tecnica = $state<Tecnica | ''>('');
  let falta = $state(false);
  let nuevo = $state(false);
  const datos = $derived(
    api('GET', '/api/diagnosticos', {
      query: { activo_id, tecnica: tecnica || undefined, por_decidir: falta ? 1 : undefined },
    }),
  );
</script>

<div class="cabecera">
  <h1>Informes de especialistas</h1>
  {#if mide && !nuevo}
    <div class="herramientas">
      <button class="btn primario" type="button" onclick={() => (nuevo = true)}>Apuntar un informe</button>
    </div>
  {/if}
</div>
{#if nuevo}
  <FormDiagnostico
    activo={activo_id}
    alGuardar={(id) => void goto(resolve('/diagnosticos/[id]', { id: String(id) }))}
    alCancelar={() => (nuevo = false)}
  />
{:else}
  <p class="muted">Vibraciones, termografías, aceites: lo que ha visto quien sabe y qué se ha decidido.</p>
  <div class="fila">
    <label>
      <select aria-label="Técnica" bind:value={tecnica}>
        <option value="">Todas las técnicas</option>
        {#each Object.entries(TECNICAS) as [k, n] (k)}<option value={k}>{n}</option>{/each}
      </select>
    </label>
    <label class="fila"><input type="checkbox" bind:checked={falta} />Solo los que hay que decidir</label>
    {#if activo_id}<a href={resolve('/diagnosticos')}>Ver los de todas las máquinas</a>{/if}
  </div>
  <Cargando promesa={datos}>
    {#snippet children(d)}
      {#if d.por_decidir && !falta}
        <p>
          <span class="chapa aviso">{d.por_decidir}</span>
          {d.por_decidir === 1 ? 'informe espera' : 'informes esperan'} que se decida algo.
        </p>
      {/if}
      {#if d.lista.length === 0}
        <p class="muted">No hay ninguno.</p>
      {:else}
        <ul class="lista">
          {#each d.lista as x (x.id)}
            <li class:anulado={x.anulado}>
              <a href={resolve('/diagnosticos/[id]', { id: String(x.id) })}>{x.activo}: {TECNICAS[x.tecnica]}</a>
              <span class="muted">{fecha(x.fecha)}</span>
              <span class="chapa {RESULTADOS[x.resultado].tono}">{RESULTADOS[x.resultado].nombre}</span>
              {#if x.anulado}<span class="chapa gris">Anulado</span>{/if}
              {#if x.orden_id}<span class="muted">orden {x.orden_id}</span>{/if}
              <div class="muted visto">{x.observacion}</div>
            </li>
          {/each}
        </ul>
      {/if}
    {/snippet}
  </Cargando>
{/if}

<style>
  .lista {
    list-style: none;
    margin: 12px 0;
    padding: 0;
  }
  .lista li {
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
  }
  .visto {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .anulado {
    opacity: 0.85;
  }
</style>
