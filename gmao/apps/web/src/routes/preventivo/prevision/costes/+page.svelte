<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { type Costes, faltaTexto } from '#lib/features/preventivo/coste-previsto.ts';
  import Desviaciones from '#lib/features/preventivo/Desviaciones.svelte';
  import { frecuenciaTexto, nombreMes } from '#lib/features/preventivo/planes.ts';
  import ProbarPlanes from '#lib/features/preventivo/ProbarPlanes.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { descargarCsv, euros, fecha } from '#lib/ui/formato.ts';

  /** Lo que costarán los planes, qué pasaría con otra frecuencia y si lo previsto se parece a lo real. */
  let meses = $state(12);
  let especialidad = $state('');
  let oficios = $state.raw<{ codigo: string; nombre: string }[]>([]);
  void api('GET', '/api/maestros/{lista}', { params: { lista: 'especialidades' } })
    .then((l) => (oficios = l.filas))
    .catch(() => {});
  const carga = $derived(api('GET', '/api/planes/costes', { query: { meses, especialidad } }));
  const total = (c: Costes) => c.meses.reduce((s, m) => s + m.total, 0);
  const sinDatos = (c: Costes) => c.planes.filter((p) => p.cada_vez.falta.length).length;

  const bajarMeses = (c: Costes) =>
    descargarCsv(
      `coste-previsto-meses-${c.hoy}.csv`,
      ['Mes', 'Mano de obra', 'Materiales', 'Proveedores', 'Total', 'Veces sin todos los datos', 'Datos a fecha de'],
      c.meses.map((m) => [m.mes, m.mano_obra, m.materiales, m.servicio, m.total, m.sin_datos, fecha(c.hoy)]),
    );
  const bajarPlanes = (c: Costes) =>
    descargarCsv(
      `coste-previsto-planes-${c.hoy}.csv`,
      [
        ...['Plan', 'Máquina', 'Cada cuánto', 'Proveedor', 'Veces', 'Mano de obra cada vez', 'Materiales cada vez'],
        ...['Proveedor cada vez', 'Total', 'Falta saber', 'Hasta', 'Datos a fecha de'],
      ],
      c.planes.map((p) => [
        ...[p.titulo, p.activo_codigo, frecuenciaTexto(p), p.proveedor, p.veces, p.cada_vez.mano_obra],
        ...[p.cada_vez.materiales, p.cada_vez.servicio, p.total, faltaTexto(p.cada_vez.falta)],
        ...[fecha(c.hasta), fecha(c.hoy)],
      ]),
    );
</script>

<p><a href={resolve('/preventivo/prevision')}>← Previsión</a></p>
<header class="cabeza">
  <h1>Lo que costarán los planes</h1>
  <span class="fila">
    <select aria-label="Especialidad" bind:value={especialidad}>
      <option value="">Todas las especialidades</option>
      {#each oficios as o (o.codigo)}<option value={o.codigo}>{o.nombre}</option>{/each}
    </select>
    <select aria-label="Meses" bind:value={meses}>
      {#each [3, 6, 12] as m (m)}<option value={m}>Próximos {m} meses</option>{/each}
    </select>
  </span>
</header>

<Cargando promesa={carga}>
  {#snippet children(c: Costes)}
    {@const a = c.anio}
    {@const faltan = sinDatos(c)}
    <div class="cifras">
      <div><span class="grande">{euros(total(c))}</span> en los próximos {c.meses.length} meses</div>
      <div><span class="grande">{euros(a.real)}</span> ya gastado en {a.anio}</div>
      <div><span class="grande">{euros(a.en_marcha)}</span> en órdenes sin terminar</div>
      <div><span class="grande">{euros(a.previsto)}</span> por venir hasta fin de {a.anio}</div>
    </div>
    {#if faltan}
      <p class="aviso-suave">
        <Icono nombre="circle-alert" tamano={16} />
        {faltan === 1 ? 'A un plan le falta' : `A ${faltan} planes les falta`} algún dato, así que costará más de lo que sale
        aquí.
      </p>
    {/if}
    {#if c.sin_uso.length}
      <p class="aviso-suave">
        <Icono nombre="circle-alert" tamano={16} />
        <span>
          No se cuentan, porque nadie ha apuntado el uso de la máquina:
          {#each c.sin_uso as x, i (x.id)}{i ? ', ' : ' '}<a
              href={resolve('/preventivo/planes/[id]', { id: String(x.id) })}
            >
              {x.titulo} ({x.activo_codigo})
            </a>{/each}.
        </span>
      </p>
    {/if}
    {#if c.planes.length}
      <div class="con-boton">
        <h2>Mes a mes</h2>
        <button class="btn sutil" type="button" onclick={() => bajarMeses(c)}>
          <Icono nombre="download" tamano={15} />Descargar
        </button>
      </div>
      <div class="tabla-ancha">
        <table>
          <thead>
            <tr><th>Mes</th><th>Mano de obra</th><th>Materiales</th><th>Proveedores</th><th>Total</th></tr>
          </thead>
          <tbody>
            {#each c.meses as m (m.mes)}
              <tr>
                <td>{nombreMes(m.mes)}</td>
                <td>{euros(m.mano_obra)}</td>
                <td>{euros(m.materiales)}</td>
                <td>{euros(m.servicio)}</td>
                <td><strong>{euros(m.total)}</strong></td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <div class="con-boton">
        <h2>Plan a plan</h2>
        <button class="btn sutil" type="button" onclick={() => bajarPlanes(c)}>
          <Icono nombre="download" tamano={15} />Descargar
        </button>
      </div>
      <div class="tabla-ancha">
        <table>
          <thead><tr><th>Plan</th><th>Veces</th><th>Cada vez</th><th>Total</th><th>Falta saber</th></tr></thead>
          <tbody>
            {#each [...c.planes].sort((x, y) => y.total - x.total) as p (p.id)}
              <tr>
                <td>
                  <a href={resolve('/preventivo/planes/[id]', { id: String(p.id) })}>{p.titulo}</a>
                  <span class="sub">
                    {p.activo_codigo} · {frecuenciaTexto(p)}{p.proveedor ? ` · ${p.proveedor}` : ''}
                  </span>
                </td>
                <td>{p.veces}</td>
                <td>{euros(p.cada_vez.total)}</td>
                <td>{euros(p.total)}</td>
                <td>{faltaTexto(p.cada_vez.falta)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}<p class="muted">No toca nada en estos meses.</p>{/if}
  {/snippet}
</Cargando>

<h2>Probar otra frecuencia</h2>
<ProbarPlanes {meses} />

<h2>Lo previsto y lo real</h2>
<Desviaciones />

<style>
  .cabeza,
  .con-boton {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px 16px;
  }
  .con-boton h2 {
    flex: 1;
  }
  .cabeza select {
    width: auto;
    max-width: 100%;
  }
  .aviso-suave {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    color: var(--muted);
  }
  .aviso-suave :global(svg) {
    flex: none;
    margin-top: 4px;
  }
  td {
    white-space: nowrap;
  }
</style>
