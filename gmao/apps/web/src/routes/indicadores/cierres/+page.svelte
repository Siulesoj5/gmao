<script lang="ts">
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import CabeceraIndicadores from '#lib/features/indicadores/CabeceraIndicadores.svelte';
  import { CUMPLE, cifra } from '#lib/features/indicadores/catalogo.ts';
  import { nombreMes } from '#lib/features/preventivo/planes.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Lo que valía cada indicador al cerrar el mes. Si luego se corrigen datos, se ve la diferencia. */
  const mayuscula = (t: string) => `${t[0]!.toUpperCase()}${t.slice(1)}`;
  let elegido = $state(page.url.searchParams.get('mes') ?? '');
  let revision = $state(0);
  let recalculando = $state(false);
  let motivo = $state('');
  let version = $state(0);
  const datos = $derived(
    (void version,
    api('GET', '/api/indicadores/cierres', {
      query: { mes: elegido || undefined, revision: revision || undefined },
    })),
  );
  const form = new EstadoForm();
  function recalcular(e: SubmitEvent, mes: string) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/indicadores/cierres', { body: { mes, motivo: motivo.trim() } });
      avisos.ok('Mes calculado otra vez');
      [recalculando, motivo, revision, elegido] = [false, '', 0, mes];
      version++;
    });
  }
</script>

<CabeceraIndicadores actual="cierres" />

<Cargando promesa={datos}>
  {#snippet children(d)}
    {#if d.mes && d.revision}
      {@const mes = d.mes}
      {@const cierre = d.meses.find((m) => m.mes === mes && m.revision === d.revision)}
      {@const cambiados = d.lista.filter((x) => x.valor !== x.hoy).length}
      <div class="fila">
        <select aria-label="Mes" value={mes} onchange={(e) => ([elegido, revision] = [e.currentTarget.value, 0])}>
          {#each [...new Set(d.meses.map((m) => m.mes))] as m (m)}
            <option value={m}>{mayuscula(nombreMes(m))}</option>
          {/each}
        </select>
        {#if d.meses.filter((m) => m.mes === mes).length > 1}
          <select aria-label="Revisión" value={d.revision} onchange={(e) => (revision = Number(e.currentTarget.value))}>
            {#each d.meses.filter((m) => m.mes === mes) as m (m.revision)}
              <option value={m.revision}>{m.revision === 1 ? 'Como se cerró' : `Revisión ${m.revision}`}</option>
            {/each}
          </select>
        {/if}
        {#if d.puede_cambiar && !recalculando}
          <button class="btn" type="button" onclick={() => (recalculando = true)}>Calcularlo otra vez</button>
        {/if}
      </div>
      <p class="muted">
        Calculado el {fechaHora(cierre!.creado)}{cierre!.motivo
          ? `${cierre!.usuario ? ` por ${cierre!.usuario}` : ''}: ${cierre!.motivo}`
          : ''}.
        {cambiados
          ? `${cambiados === 1 ? '1 indicador sale distinto' : `${cambiados} indicadores salen distintos`} hoy, porque después se han apuntado o corregido datos.`
          : 'Hoy sale lo mismo.'}
      </p>
      {#if recalculando}
        <form onsubmit={(e) => recalcular(e, mes)}>
          <label>
            Por qué hay que calcularlo otra vez
            <input required maxlength="300" bind:value={motivo} />
          </label>
          <p class="muted">Lo que valía al cerrarlo se conserva.</p>
          {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
          <div class="fila">
            <button class="btn primario" disabled={form.ocupado}>Calcular</button>
            <button class="btn sutil" type="button" onclick={() => (recalculando = false)}>Cancelar</button>
          </div>
        </form>
      {/if}
      <div class="tabla-ancha">
        <table>
          <thead><tr><th>Indicador</th><th class="num">Valía</th><th class="num">Hoy sale</th><th></th></tr></thead>
          <tbody>
            {#each d.lista as x (x.indicador)}
              <tr>
                <td>
                  {x.nombre}
                  {#if x.otra_formula}<span class="sub">Se calculaba de otra forma</span>{/if}
                </td>
                <td class="num" style:white-space="nowrap">{x.valor === null ? 'Sin datos' : cifra(x.valor, x)}</td>
                <td class="num" class:distinto={x.valor !== x.hoy}>
                  {x.valor === x.hoy ? 'Igual' : x.hoy === null ? 'Sin datos' : cifra(x.hoy, x)}
                </td>
                <td>
                  {#if x.cumple}<span class="chapa {CUMPLE[x.cumple].tono}">{CUMPLE[x.cumple].nombre}</span>{/if}
                  {#if x.estado === 'parcial'}<span class="chapa gris">Faltaban datos</span>{/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <p class="muted">
        {d.mes
          ? `${mayuscula(nombreMes(d.mes))} no está cerrado.`
          : 'Todavía no hay ningún mes cerrado. El día 5 de cada mes se guarda solo lo que valía cada indicador en el anterior.'}
      </p>
    {/if}
  {/snippet}
</Cargando>

<style>
  form {
    display: grid;
    gap: 12px;
    max-width: 560px;
    margin-bottom: 16px;
  }
  label {
    display: grid;
    gap: 4px;
  }
  .sub {
    display: block;
    color: var(--muted);
    font-size: 13px;
  }
  .distinto {
    color: var(--warn, var(--danger));
    font-weight: 600;
  }
</style>
