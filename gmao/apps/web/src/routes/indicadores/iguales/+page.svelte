<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import CabeceraIndicadores from '#lib/features/indicadores/CabeceraIndicadores.svelte';
  import { falta } from '#lib/features/indicadores/iguales.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fechaLocal, numero, sumarDias } from '#lib/ui/formato.ts';

  /** Máquinas del mismo modelo, o de la misma clase, una al lado de otra: cuál falla más y cuál tarda más en arreglarse. */
  const hoy = fechaLocal();
  let desde = $state(page.url.searchParams.get('desde') ?? sumarDias(hoy, -365));
  let hasta = $state(page.url.searchParams.get('hasta') ?? hoy);
  let grupo = $state(page.url.searchParams.get('grupo') ?? '');
  const datos = $derived(
    desde && hasta && desde <= hasta
      ? api('GET', '/api/indicadores/iguales', { query: { desde, hasta, ...(grupo ? { grupo } : {}) } })
      : null,
  );
  const n = (v: number | null, unidad: string, d = 1) => (v === null ? '—' : `${numero(v, d)} ${unidad}`);
</script>

<CabeceraIndicadores actual="iguales" />
{#if !datos}
  <p class="muted">Elige desde cuándo y hasta cuándo.</p>
{:else}
  <Cargando promesa={datos}>
    {#snippet children(d)}
      {#if !d.grupos.length}
        <p class="muted">No hay dos máquinas del mismo modelo ni de la misma clase.</p>
      {:else}
        <div class="filtros">
          <label>
            Qué se compara
            <select value={d.grupo ?? ''} onchange={(e) => (grupo = e.currentTarget.value)}>
              {#if !d.grupo}<option value="">Elige…</option>{/if}
              {#each [{ t: 'modelo', n: 'Del mismo modelo' }, { t: 'clase', n: 'De la misma clase' }] as g (g.t)}
                {@const suyos = d.grupos.filter((x) => x.tipo === g.t)}
                {#if suyos.length}
                  <optgroup label={g.n}>
                    {#each suyos as x (x.clave)}<option value={x.clave}>{x.nombre} ({x.cuantas})</option>{/each}
                  </optgroup>
                {/if}
              {/each}
            </select>
          </label>
          <label>Desde <CampoFecha bind:value={desde} /></label>
          <label>Hasta <CampoFecha bind:value={hasta} /></label>
        </div>
        {#if d.grupo}
          {#each d.maquinas.filter((m) => m.falla_mas) as m (m.id)}
            <p class="aviso" role="status">
              <strong>{m.codigo}</strong> falla {numero(m.veces!, 1)} veces más a menudo que las demás, para las mismas horas
              de trabajo.
            </p>
          {/each}
          <div class="tabla-ancha">
            <table>
              <thead>
                <tr>
                  <th>Máquina</th>
                  <th class="num">Horas de uso</th>
                  <th class="num">Averías</th>
                  <th class="num">Horas entre averías</th>
                  <th class="num">Horas en arreglarla</th>
                  <th class="num">Disponibilidad</th>
                </tr>
              </thead>
              <tbody>
                {#each d.maquinas as m (m.id)}
                  <tr>
                    <td>
                      <a href={resolve('/activos/[id]', { id: String(m.id) })}>{m.codigo}</a>
                      <span class="muted">{m.nombre}</span>
                      {#if falta(m)}<span class="falta">{falta(m)}</span>{/if}
                    </td>
                    <td class="num">{m.horas ? n(m.horas, 'h', 0) : '—'}</td>
                    <td class="num">{m.averias}</td>
                    <td class="num">{n(m.mtbf, 'h', 0)}</td>
                    <td class="num">{n(m.mttr, 'h')}</td>
                    <td class="num">{n(m.disponibilidad, '%')}</td>
                  </tr>
                {/each}
              </tbody>
              <tfoot>
                <tr>
                  <td>Todas juntas</td>
                  <td class="num">{n(d.conjunto.horas, 'h', 0)}</td>
                  <td class="num">{d.conjunto.averias}</td>
                  <td class="num">{n(d.conjunto.mtbf, 'h', 0)}</td>
                  <td class="num">{n(d.conjunto.mttr, 'h')}</td>
                  <td class="num">{n(d.conjunto.disponibilidad, '%')}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          {#if d.sin_horas}
            <p>
              {d.sin_horas === 1 ? 'Una máquina no tiene' : `${d.sin_horas} máquinas no tienen`} horas de uso apuntadas: no
              {d.sin_horas === 1 ? 'entra' : 'entran'} en la comparación.
            </p>
          {/if}
          <p class="muted">
            Las horas entre averías son el MTBF, y las de arreglarla, el MTTR. Son las averías terminadas en esas
            fechas. Se avisa de una máquina si tiene al menos tres y falla más del doble que las demás por hora de
            trabajo. Las de una misma clase pueden ser distintas entre sí: compáralas con cuidado.
          </p>
        {/if}
      {/if}
    {/snippet}
  </Cargando>
{/if}

<style>
  .falta {
    display: block;
    font-size: 13px;
    max-width: 190px;
    white-space: normal;
    color: var(--warn);
  }
  .filtros {
    display: flex;
    flex-wrap: wrap;
    gap: 12px 16px;
    margin: 16px 0;
  }
  .filtros label {
    display: grid;
    gap: 4px;
    min-width: 0;
  }
  .filtros select {
    max-width: 100%;
  }
</style>
