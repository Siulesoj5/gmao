<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import AltaActivo from '#lib/features/activos/AltaActivo.svelte';
  import { ESTADOS_ACTIVO } from '#lib/features/activos/etiquetas.ts';
  import TarjetaMaquina from '#lib/features/activos/TarjetaMaquina.svelte';
  import { enArbol, guardarVista, leerVista, porCodigo, type Vista } from '#lib/features/activos/vistas.ts';
  import BarrasHorizontales from '#lib/features/indicadores/BarrasHorizontales.svelte';
  import { periodos } from '#lib/features/inicio/resumen.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';

  /**
   * Máquinas: la vista visual (por defecto) enseña cada máquina con su dibujo, estado y averías del último año, y
   * debajo gráficas de averías y parada por máquina y por clase. La vista de lista es la tabla de siempre.
   */
  const sesion = leerSesion();
  const veIndicadores = sesion.puede('indicadores.ver');
  let alta = $state(false);
  let buscar = $state('');
  let vista = $state<Vista>(leerVista());
  let clase = $state('');
  const activos = api('GET', '/api/activos');
  const anio = periodos(365).actual;
  const pareto = (dimension: 'activo' | 'clase', medida: 'numero' | 'horas_parada') =>
    veIndicadores
      ? api('GET', '/api/indicadores/pareto', { query: { ...anio, dimension, medida } }).then((r) => r.barras)
      : Promise.resolve([]);
  const datos = Promise.all([
    activos,
    pareto('activo', 'numero'),
    pareto('activo', 'horas_parada'),
    pareto('clase', 'numero'),
  ]);
  const coincide = (a: { codigo: string; nombre: string; ubicacion: string; clase: string | null }) =>
    (!clase || a.clase === clase) &&
    `${a.codigo} ${a.nombre} ${a.ubicacion}`.toLowerCase().includes(buscar.trim().toLowerCase());

  function cambiar(v: Vista) {
    vista = v;
    guardarVista(v);
  }
</script>

<div class="fila cabeza">
  <h1>Máquinas</h1>
  <div class="fila">
    <div class="vistas" role="group" aria-label="Vista">
      <button type="button" aria-pressed={vista === 'visual'} onclick={() => cambiar('visual')}>Visual</button>
      <button type="button" aria-pressed={vista === 'lista'} onclick={() => cambiar('lista')}>Lista</button>
    </div>
    {#if sesion.puede('activos.editar')}
      <button class="btn primario" type="button" onclick={() => (alta = !alta)}>Nueva máquina</button>
    {/if}
  </div>
</div>
{#if alta}
  <AltaActivo
    alGuardar={(id) => goto(resolve('/activos/[id]', { id: String(id) }))}
    alCancelar={() => (alta = false)}
  />
{/if}

<Cargando promesa={datos}>
  {#snippet children([lista, averias, paradas, porClase])}
    {@const nAverias = porCodigo(averias)}
    {@const nParada = porCodigo(paradas)}
    {@const paradaMaxima = Math.max(0, ...nParada.values())}
    {@const clases = [...new Set(lista.map((a) => a.clase).filter((c): c is string => !!c))].sort()}
    {@const visibles = lista.filter(coincide)}

    {#if vista === 'visual'}
      <div class="resumen">
        <div><span class="grande">{lista.filter((a) => a.estado === 'servicio').length}</span> en servicio</div>
        <div class:alerta={lista.some((a) => a.estado === 'parada')}>
          <span class="grande">{lista.filter((a) => a.estado === 'parada').length}</span> paradas
        </div>
        <div><span class="grande">{lista.filter((a) => a.ordenes_abiertas > 0).length}</span> con órdenes abiertas</div>
        {#if veIndicadores}
          <div>
            <span class="grande">{averias.reduce((s, b) => s + b.valor, 0)}</span> averías en 12 meses
          </div>
        {/if}
      </div>
    {/if}

    <div class="fila filtros">
      <input class="buscar" type="search" placeholder="Buscar por código, nombre o ubicación" bind:value={buscar} />
      <div class="clases" role="group" aria-label="Clase de equipo">
        <button type="button" aria-pressed={clase === ''} onclick={() => (clase = '')}>Todas</button>
        {#each clases as c (c)}
          <button type="button" aria-pressed={clase === c} onclick={() => (clase = c)}>{c}</button>
        {/each}
      </div>
    </div>

    {#if vista === 'visual'}
      {#if visibles.length === 0}
        <p class="muted">No hay máquinas{buscar || clase ? ' que coincidan' : ' todavía'}.</p>
      {/if}
      <div class="maquinas">
        {#each visibles as a (a.id)}
          <TarjetaMaquina
            activo={a}
            averias={nAverias.get(a.codigo) ?? 0}
            parada={nParada.get(a.codigo) ?? 0}
            {paradaMaxima}
          />
        {/each}
      </div>
      {#if veIndicadores}
        <p class="muted nota">
          Averías y horas de parada de los últimos 12 meses. La barra naranja compara la parada de cada máquina con la
          que más paró.
        </p>

        <h2>Gráficas del último año</h2>
        <div class="graficas">
          <BarrasHorizontales
            barras={averias.slice(0, 8)}
            unidad={['avería', 'averías']}
            titulo="Averías por máquina"
          />
          <BarrasHorizontales barras={paradas.slice(0, 8)} unidad="h" titulo="Horas de parada por máquina" />
          <BarrasHorizontales
            barras={porClase}
            unidad={['avería', 'averías']}
            titulo="Averías por clase de equipo"
            nombre={(c) => c}
            apilada
          />
        </div>
      {/if}
    {:else}
      <table>
        <thead>
          <tr>
            <th>Código</th><th>Nombre</th><th>Clase</th><th>Ubicación</th><th>Criticidad</th><th>Estado</th><th
              class="num"
            >
              Horas de uso
            </th><th class="num">OT abiertas</th>
          </tr>
        </thead>
        <tbody>
          {#each enArbol(visibles) as a (a.id)}
            <tr>
              <td style="padding-left: {a.nivel * 18}px">
                {#if a.nivel}<span class="muted">└ </span>{/if}<a href={resolve('/activos/[id]', { id: String(a.id) })}>
                  {a.codigo}
                </a>
              </td>
              <td>{a.nombre}</td>
              <td>{a.clase ?? '—'}</td>
              <td>{a.ubicacion || '—'}</td>
              <td>{a.criticidad}</td>
              <td><span class="chapa" class:alerta={a.estado === 'parada'}>{ESTADOS_ACTIVO[a.estado]}</span></td>
              <td class="num">{a.horas_uso.toLocaleString('es-ES')}</td>
              <td class="num">{a.ordenes_abiertas}</td>
            </tr>
          {:else}
            <tr>
              <td colspan="8" class="muted">No hay máquinas{buscar || clase ? ' que coincidan' : ' todavía'}.</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  {/snippet}
</Cargando>

<style>
  .cabeza {
    justify-content: space-between;
  }
  .vistas,
  .clases {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .vistas button,
  .clases button {
    font: inherit;
    font-size: 14px;
    border: 0;
    background: transparent;
    color: var(--muted);
    padding: 5px 12px;
    border-radius: 999px;
    cursor: pointer;
  }
  .vistas button:hover,
  .clases button:hover {
    color: var(--text);
  }
  .vistas button[aria-pressed='true'],
  .clases button[aria-pressed='true'] {
    background: var(--accent-soft);
    color: var(--text);
    font-weight: 600;
  }
  .resumen {
    display: flex;
    flex-wrap: wrap;
    gap: 12px 40px;
    color: var(--muted);
    margin: 4px 0 20px;
  }
  .grande {
    display: block;
    font-size: 36px;
    font-weight: 700;
    line-height: 1.1;
    color: var(--text);
    font-variant-numeric: tabular-nums;
  }
  .alerta .grande {
    color: var(--danger);
  }
  .filtros {
    margin-bottom: 16px;
    gap: 12px 24px;
  }
  .buscar {
    width: min(340px, 100%);
  }
  .maquinas {
    display: grid;
    gap: 16px 24px;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  }
  @media (max-width: 600px) {
    .maquinas {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px 12px;
    }
  }
  .nota {
    font-size: 13px;
    margin-top: 16px;
  }
  .graficas {
    display: grid;
    gap: 32px 48px;
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
  }
</style>
