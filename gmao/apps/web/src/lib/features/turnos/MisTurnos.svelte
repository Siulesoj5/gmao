<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { fecha } from '#lib/ui/formato.ts';
  import { DIAS, entre, GUARDIAS, loDelDia } from './vista.ts';

  /** Mis próximas dos semanas y mis guardias. Sin turno ni guardias no sale nada. */
  const datos = api('GET', '/api/turnos/mio').catch(() => null);
  const nombreDia = (d: string) => DIAS[(new Date(d).getUTCDay() + 6) % 7];
</script>

{#await datos then x}
  {#if x && (x.dias.length || x.guardias.length)}
    <section class="panel">
      <h2>Mis turnos</h2>
      {#each x.guardias as g (g.desde)}
        <p><strong>Guardia</strong> {entre(g.desde, g.hasta)}. {GUARDIAS[g.tipo]}.</p>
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
