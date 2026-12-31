<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';
  import Llamada from './Llamada.svelte';
  import Llamadas from './Llamadas.svelte';
  import { DIAS, entre, GUARDIAS, loDelDia } from './vista.ts';

  /** Mis próximas dos semanas y mis guardias. Sin turno ni guardias no sale nada. */
  let version = $state(0);
  const datos = $derived((void version, api('GET', '/api/turnos/mio').catch(() => null)));
  const hoy = fechaLocal();
  let apuntando = $state<number | null>(null);
  const hecho = () => {
    apuntando = null;
    version++;
  };
  const nombreDia = (d: string) => DIAS[(new Date(d).getUTCDay() + 6) % 7];
</script>

{#await datos then x}
  {#if x && (x.dias.length || x.guardias.length)}
    <section class="panel">
      <h2>Mis turnos</h2>
      {#each x.guardias as g (g.id)}
        <p><strong>Guardia</strong> {entre(g.desde, g.hasta)}. {GUARDIAS[g.tipo]}.</p>
        <Llamadas lista={g.llamadas} alCambiar={hecho} />
        {#if apuntando === g.id}
          <Llamada guardia={g} alGuardar={hecho} alCancelar={() => (apuntando = null)} />
        {:else if g.desde <= hoy}
          <button class="btn" type="button" onclick={() => (apuntando = g.id)}>Me han llamado</button>
        {/if}
      {/each}
      {#if x.dias.length}
        <ol>
          {#each x.dias as d (d.dia)}
            <li class:muted={d.motivo !== null}>
              <span>{nombreDia(d.dia)} {fecha(d.dia).slice(0, 5)}</span>
              {d.motivo === 'no_esta' ? 'No estás' : d.motivo === 'libra' ? 'Libras' : loDelDia(d)}
            </li>
          {/each}
        </ol>
      {/if}
    </section>
  {/if}
{/await}

<style>
  section {
    margin: 12px 0 24px;
  }
  ol {
    list-style: none;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 4px 24px;
  }
  li span {
    display: inline-block;
    min-width: 120px;
  }
</style>
