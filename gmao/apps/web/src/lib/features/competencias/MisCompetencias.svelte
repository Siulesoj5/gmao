<script lang="ts">
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import { fecha } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';
  import { NIVELES, nombreNivel, RESULTADOS } from './vista.ts';

  /** Lo que sé hacer, cómo me veo y mi formación. Si no se usa, no sale nada. */
  let datos = $state.raw<Respuesta<'/api/competencias/mias'> | null>(null);
  void api('GET', '/api/competencias/mias')
    .then((x) => (datos = x))
    .catch(() => undefined);
  async function decir(id: number, nivel: number) {
    try {
      await api('PUT', '/api/competencias/mias/{id}', { params: { id }, body: { nivel } });
      avisos.ok('Guardado');
    } catch (e) {
      avisos.error(mensajeDeError(e));
    }
  }
</script>

{#if datos?.competencias.length || datos?.formaciones.length}
  <section class="panel">
    <h2>Lo que sé hacer</h2>
    {#if datos.competencias.length}
      <p class="muted">Tu nivel lo pone quien organiza el trabajo. Tú puedes decir cómo te ves.</p>
      <ul>
        {#each datos.competencias as k (k.id)}
          <li>
            <div>
              <strong>{k.nombre}</strong>
              <div>
                {nombreNivel(k.nivel)}
                {#if k.pide && (k.nivel ?? -1) < k.pide}
                  <span class="chapa aviso">Tu trabajo pide: {NIVELES[k.pide]!.toLowerCase()}</span>
                {/if}
              </div>
              {#if k.criterios}<div class="muted">{k.criterios}</div>{/if}
            </div>
            <label>
              Yo diría
              <select value={k.propia ?? ''} onchange={(e) => void decir(k.id, Number(e.currentTarget.value))}>
                <option value="" disabled>Elige…</option>
                {#each NIVELES as n, i (n)}<option value={i}>{n}</option>{/each}
              </select>
            </label>
          </li>
        {/each}
      </ul>
    {/if}
    {#if datos.formaciones.length}
      <h3>Mi formación</h3>
      <ul>
        {#each datos.formaciones as f (f.id)}
          <li>
            <span>{f.nombre}, {f.desde === f.hasta ? '' : 'desde '}el {fecha(f.desde)}</span>
            <span class="chapa {RESULTADOS[f.resultado].tono}">{RESULTADOS[f.resultado].nombre}</span>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
{/if}

<style>
  section {
    margin: 12px 0 24px;
  }
  ul {
    list-style: none;
    padding: 0;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 8px 16px;
    padding: 10px 0;
    border-bottom: 1px solid var(--border);
  }
  .chapa {
    white-space: normal;
  }
</style>
