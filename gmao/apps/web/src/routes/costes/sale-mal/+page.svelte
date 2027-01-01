<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import { ORIGENES } from '#lib/features/calidad/vista.ts';
  import { enPalabras, nombreMes, PARTES } from '#lib/features/costes/sale-mal.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { euros, eurosRedondos, fechaLocal, numero } from '#lib/ui/formato.ts';

  /** Lo que se gasta porque algo salió mal: arreglarlo, volver a arreglarlo y tirar lo que llegó mal. */
  const sesion = leerSesion();
  const hoy = fechaLocal();
  const hace1 = `${Number(hoy.slice(0, 4)) - 1}${hoy.slice(4)}`.replace('-02-29', '-02-28');
  let desde = $state(page.url.searchParams.get('desde') ?? hace1);
  let hasta = $state(page.url.searchParams.get('hasta') ?? hoy);
  const datos = $derived(
    desde && hasta && desde <= hasta ? api('GET', '/api/costes/sale-mal', { query: { desde, hasta } }) : null,
  );
  const veNc = sesion.puede('ordenes.ver_todas') && sesion.tieneModulo('mejora');
</script>

<div class="cabecera">
  <h1>Lo que cuesta lo que sale mal</h1>
  <div class="herramientas">
    <label>Desde <CampoFecha bind:value={desde} /></label>
    <label>Hasta <CampoFecha bind:value={hasta} /></label>
  </div>
</div>
{#if !datos}
  <p class="muted">Elige desde cuándo y hasta cuándo.</p>
{:else}
  <Cargando promesa={datos}>
    {#snippet children(d)}
      {@const mayor = Math.max(1, ...d.por_mes.map((m) => m.importe))}
      <p><strong class="grande">{eurosRedondos(d.total)}</strong> {enPalabras(d)}</p>
      {#if d.total}
        <div class="dos">
          <section>
            <h2>En qué se ha ido</h2>
            <dl>
              {#each PARTES as p (p.clave)}
                <div>
                  <dt>{p.nombre}<span class="muted">{p.cuando}</span></dt>
                  <dd>{euros(d.partes[p.clave])}</dd>
                </div>
              {/each}
            </dl>
          </section>
          <section>
            <h2>Mes a mes</h2>
            <dl class="meses">
              {#each d.por_mes as m (m.mes)}
                <div>
                  <dt>{nombreMes(m.mes)}</dt>
                  <dd>
                    <span class="pista">
                      <span class="barra" style:width="{(100 * m.importe) / mayor}%"></span>
                    </span>{eurosRedondos(m.importe)}
                  </dd>
                </div>
              {/each}
            </dl>
          </section>
        </div>
      {/if}
      {#if d.no_conformidades.length}
        <h2>No conformidades que más han costado</h2>
        <div class="tabla-ancha">
          <table>
            <thead>
              <tr>
                <th>No conformidad</th><th>De dónde viene</th><th class="num">Ha costado</th><th class="num">
                  Ha vuelto
                </th>
              </tr>
            </thead>
            <tbody>
              {#each d.no_conformidades as x (x.id)}
                <tr>
                  <td>
                    {#if veNc}<a href={resolve('/no-conformidades/[id]', { id: String(x.id) })}>{x.referencia}</a>
                    {:else}{x.referencia}{/if}
                    <span class="muted">{x.titulo}</span>
                  </td>
                  <td>{ORIGENES[x.origen as keyof typeof ORIGENES]}</td>
                  <td class="num">{euros(x.importe)}</td>
                  <td class="num">{x.recuperado ? euros(x.recuperado) : '—'}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
      {#if d.averias_repetidas.length}
        <h2>Averías que se han repetido</h2>
        <div class="tabla-ancha">
          <table>
            <thead>
              <tr><th>Avería</th><th>Máquina</th><th>Se había arreglado en</th><th class="num">Ha costado</th></tr>
            </thead>
            <tbody>
              {#each d.averias_repetidas as x (x.orden_id)}
                <tr>
                  <td>
                    <a href={resolve('/ordenes/[id]', { id: String(x.orden_id) })}>{x.orden_id}</a>
                    <span class="muted">{x.titulo}</span>
                  </td>
                  <td>{x.activo_codigo}</td>
                  <td><a href={resolve('/ordenes/[id]', { id: String(x.antes_id) })}>orden {x.antes_id}</a></td>
                  <td class="num">{euros(x.importe)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
      {#if d.piezas_malas}
        <p>
          Además han salido mal {numero(d.piezas_malas)} de {numero(d.piezas)} piezas. Lo que valían no se sabe y no está
          sumado.
        </p>
      {/if}
      <p class="muted">
        Una avería se repite si falla la misma pieza de la misma máquina en los 30 días siguientes a arreglarla. De una
        no conformidad cuentan las órdenes y los gastos apuntados en su ficha. Sin lo aceptado como inversión.
      </p>
    {/snippet}
  </Cargando>
{/if}

<style>
  .herramientas label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .grande {
    font-size: 26px;
  }
  .dos {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr));
    gap: 0 40px;
  }
  dl {
    margin: 0;
  }
  dl div {
    display: flex;
    justify-content: space-between;
    gap: 16px;
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  dt .muted {
    display: block;
    font-size: 13px;
  }
  dd {
    margin: 0;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .meses div {
    display: grid;
    grid-template-columns: 90px minmax(0, 1fr);
    padding: 3px 0;
    border: 0;
  }
  .meses dd {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 72px;
    align-items: center;
    gap: 8px;
    text-align: right;
  }
  .barra {
    height: 12px;
    display: block;
    border-radius: 0 3px 3px 0;
    background: var(--serie-1);
  }
</style>
