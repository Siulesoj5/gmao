<script lang="ts">
  import { resolve } from '$app/paths';
  import { api, mensajeDeError, type Respuesta } from '#lib/api/client.ts';
  import { GRAVEDADES, HITOS, PRIORIDADES, URGENCIAS } from '#lib/features/ordenes/etiquetas.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** En cuánto tiempo se atiende cada avería y qué prioridad sale de su gravedad y su urgencia. */
  type Politica = Respuesta<'/api/plazos-atencion'>;
  const NOMBRES = Object.keys(HITOS) as (keyof typeof HITOS)[];
  let politica = $state.raw<Politica | null>(null);
  let matriz = $state<number[][]>([]);
  let horas = $state<Record<string, number | null>>({});
  let laboral = $state<Record<number, boolean>>({});
  let motivo = $state('');
  let error = $state('');
  const form = new EstadoForm();

  async function leer() {
    try {
      const p = await api('GET', '/api/plazos-atencion');
      matriz = p.matriz.map((f) => [...f]);
      horas = Object.fromEntries(p.plazos.map((x) => [`${x.prioridad}${x.hito}`, x.horas]));
      laboral = Object.fromEntries([1, 2, 3, 4].map((x) => [x, p.plazos.some((y) => y.prioridad === x && y.laboral)]));
      motivo = '';
      politica = p;
    } catch (e) {
      error = mensajeDeError(e);
    }
  }
  void leer();

  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      const plazos = [1, 2, 3, 4].flatMap((prioridad) =>
        NOMBRES.flatMap((hito) => {
          const h = horas[`${prioridad}${hito}`];
          return h ? [{ prioridad, hito, horas: h, laboral: laboral[prioridad] ?? false }] : [];
        }),
      );
      await api('PUT', '/api/plazos-atencion', {
        body: { version: politica!.version, matriz: $state.snapshot(matriz), plazos, motivo: motivo.trim() },
      });
      avisos.ok('Guardado. Vale para las averías que se avisen desde ahora');
      await leer();
    });
  }
</script>

<p><a href={resolve('/correctivo')}>← Avisos de avería</a></p>
<h1>Plazos para atender las averías</h1>
{#if error}<p class="error" role="alert">{error}</p>{/if}
{#if politica}
  <p>
    Las horas se cuentan desde que se avisa. Si se pasa un plazo, el programa avisa a quien planifica y a quien tenga la
    orden. Un día después, también a quien administra.
  </p>
  {#if !politica.version}<p>Todavía no hay ningún plazo puesto.</p>{/if}
  {#if politica.heredada_de}<p class="muted">Ahora valen los de {politica.heredada_de}.</p>{/if}
  <form onsubmit={guardar}>
    <fieldset disabled={!politica.puede_cambiar}>
      <legend>Horas para cada prioridad</legend>
      <p class="muted">Deja vacío lo que no tenga plazo.</p>
      <div class="tabla">
        <table>
          <thead>
            <tr>
              <th>Prioridad</th>{#each NOMBRES as h (h)}<th>{HITOS[h]}</th>{/each}<th>Cómo se cuentan</th>
            </tr>
          </thead>
          <tbody>
            {#each [1, 2, 3, 4] as p (p)}
              <tr>
                <th scope="row">{PRIORIDADES[p]}</th>
                {#each NOMBRES as h (h)}
                  <td>
                    <input
                      type="number"
                      min="0.25"
                      max="8760"
                      step="0.25"
                      aria-label="{HITOS[h]}, prioridad {PRIORIDADES[p]}"
                      bind:value={horas[`${p}${h}`]}
                    />
                  </td>
                {/each}
                <td>
                  <select
                    aria-label="Cómo se cuentan, prioridad {PRIORIDADES[p]}"
                    disabled={!politica.con_horario}
                    bind:value={laboral[p]}
                  >
                    <option value={false}>Seguidas, también de noche</option>
                    <option value={true}>Solo el horario del taller</option>
                  </select>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <p>
        <a href={resolve('/correctivo/horario')}>Horario del taller y festivos</a>{politica.con_horario
          ? ''
          : '. Ponlo antes si quieres que las noches y los días cerrados no cuenten.'}
      </p>
    </fieldset>
    <fieldset disabled={!politica.puede_cambiar}>
      <legend>Qué prioridad sale</legend>
      <p class="muted">Según lo grave que es la avería y cuándo hace falta la máquina.</p>
      <div class="tabla">
        <table>
          <thead>
            <tr>
              <th>Gravedad</th>{#each URGENCIAS as u (u)}<th>{u}</th>{/each}
            </tr>
          </thead>
          <tbody>
            {#each GRAVEDADES as g, i (g)}
              <tr>
                <th scope="row">{g}</th>
                {#each URGENCIAS as u, j (u)}
                  <td>
                    <select aria-label="{g}. {u}" bind:value={matriz[i]![j]}>
                      {#each Object.entries(PRIORIDADES) as [v, n] (v)}<option value={Number(v)}>
                          {n}
                        </option>{/each}
                    </select>
                  </td>
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </fieldset>
    {#if politica.puede_cambiar}
      <label class="motivo">Por qué se cambia <input required maxlength="300" bind:value={motivo} /></label>
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <p><button class="btn primario" disabled={form.ocupado}>Guardar</button></p>
    {:else}
      <p class="muted">Solo lo cambia quien administra la organización.</p>
    {/if}
  </form>
  {#if politica.cambiada}
    <p class="muted">
      Último cambio: {fechaHora(politica.cambiada)}{politica.cambiada_por ? ` · ${politica.cambiada_por}` : ''}. «{politica.motivo}»
    </p>
  {/if}
{/if}

<style>
  fieldset {
    border: 0;
    padding: 0;
    margin: 24px 0;
    min-width: 0;
  }
  legend {
    font-weight: 600;
    font-size: 17px;
  }
  .tabla {
    overflow-x: auto;
  }
  tbody th {
    text-align: left;
    font: inherit;
    color: inherit;
    white-space: normal;
    vertical-align: middle;
    min-width: 110px;
  }
  td input {
    width: 90px;
  }
  .motivo {
    display: grid;
    gap: 4px;
    max-width: 560px;
  }
</style>
