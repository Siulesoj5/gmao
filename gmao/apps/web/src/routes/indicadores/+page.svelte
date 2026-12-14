<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { porCodigo, ultimoNivel } from '#lib/features/activos/vistas.ts';
  import ColumnasMes from '#lib/features/indicadores/ColumnasMes.svelte';
  import Indicador from '#lib/features/indicadores/Indicador.svelte';
  import Jackknife from '#lib/features/indicadores/Jackknife.svelte';
  import LineaMes from '#lib/features/indicadores/LineaMes.svelte';
  import MatrizCriticidad from '#lib/features/indicadores/MatrizCriticidad.svelte';
  import Pareto from '#lib/features/indicadores/Pareto.svelte';
  import { ultimosMeses } from '#lib/features/indicadores/serie.ts';
  import Cargando from '#lib/ui/Cargando.svelte';

  type Dimension = 'activo' | 'clase' | 'elemento' | 'modo' | 'mecanismo' | 'causa';
  type Medida = 'numero' | 'horas_parada' | 'coste';

  const DIMENSIONES: Record<Dimension, string> = {
    activo: 'Máquina',
    clase: 'Clase de equipo',
    elemento: 'Elemento (componente)',
    modo: 'Modo de fallo',
    mecanismo: 'Mecanismo de fallo',
    causa: 'Causa',
  };
  const MEDIDAS: Record<Medida, { nombre: string; unidad: string }> = {
    numero: { nombre: 'Número de averías', unidad: 'averías' },
    horas_parada: { nombre: 'Horas de parada', unidad: 'h' },
    coste: { nombre: 'Coste de materiales', unidad: '€' },
  };

  const hoy = new Date().toISOString().slice(0, 10);
  const haceUnAnio = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10);
  let desde = $state(haceUnAnio);
  let hasta = $state(hoy);
  let activo_id = $state(0);
  let dimension = $state<Dimension>('activo');
  let medida = $state<Medida>('numero');

  const activos = api('GET', '/api/activos');
  const periodo = $derived({ desde, hasta, activo_id: activo_id || undefined });
  const resumen = $derived(api('GET', '/api/indicadores/resumen', { query: periodo }));
  const pareto = $derived(api('GET', '/api/indicadores/pareto', { query: { ...periodo, dimension, medida } }));

  // Evolución: los indicadores de cada uno de los últimos 12 meses (de la máquina elegida o de todo el taller).
  const meses = ultimosMeses(12);
  const evolucion = $derived(
    Promise.all(
      meses.map((m) =>
        api('GET', '/api/indicadores/resumen', {
          query: { desde: m.desde, hasta: m.hasta, activo_id: activo_id || undefined },
        }).then((r) => ({ ...m, r })),
      ),
    ),
  );

  // Jack-knife: averías y horas de parada de cada categoría, en el periodo y la dimensión elegidos.
  let dimensionJk = $state<Dimension>('activo');
  const jk = $derived(
    Promise.all([
      api('GET', '/api/indicadores/pareto', { query: { ...periodo, dimension: dimensionJk, medida: 'numero' } }),
      api('GET', '/api/indicadores/pareto', { query: { ...periodo, dimension: dimensionJk, medida: 'horas_parada' } }),
    ]),
  );
  const nombreJk = $derived((c: string) =>
    dimensionJk === 'activo'
      ? c.split(' · ')[0]!
      : dimensionJk === 'elemento'
        ? ultimoNivel(c)
        : c.split(' · ').at(-1)!,
  );

  // Matriz de criticidad: cada máquina por su criticidad y sus averías del periodo.
  const matriz = $derived(
    Promise.all([
      activos,
      api('GET', '/api/indicadores/pareto', { query: { desde, hasta, dimension: 'activo', medida: 'numero' } }),
    ]).then(([lista, p]) => {
      const n = porCodigo(p.barras);
      return lista.map((a) => ({
        id: a.id,
        codigo: a.codigo,
        criticidad: a.criticidad,
        averias: n.get(a.codigo) ?? 0,
      }));
    }),
  );
</script>

<h1>Indicadores</h1>

<div class="fila filtros">
  <label class="campo"><span>Desde</span><input type="date" bind:value={desde} /></label>
  <label class="campo"><span>Hasta</span><input type="date" bind:value={hasta} /></label>
  <label class="campo">
    <span>Máquina</span>
    <select bind:value={activo_id}>
      <option value={0}>Todo el taller</option>
      {#await activos then lista}
        {#each lista as a (a.id)}<option value={a.id}>{a.codigo} · {a.nombre}</option>{/each}
      {/await}
    </select>
  </label>
</div>

<Cargando promesa={resumen}>
  {#snippet children(r)}
    <div class="rejilla">
      <Indicador nombre="MTBF" valor={r.mtbf} unidad="h" ayuda="Tiempo medio entre fallos (UNE-EN 13306)" />
      <Indicador nombre="MTTR" valor={r.mttr} unidad="h" ayuda="Tiempo medio de reparación (UNE-EN 13306)" />
      <Indicador
        nombre="Disponibilidad"
        valor={r.disponibilidad}
        unidad="%"
        ayuda="Funcionamiento / (funcionamiento + parada)"
      />
      <Indicador
        nombre="Preventivo"
        valor={r.porcentaje_preventivo}
        unidad="%"
        ayuda="De las horas de mantenimiento (UNE-EN 15341)"
      />
      <Indicador nombre="Averías" valor={r.fallos} unidad="" ayuda="Correctivas terminadas en el periodo" />
      <Indicador nombre="Funcionamiento" valor={r.horas_funcionamiento} unidad="h" ayuda="Horas de uso registradas" />
    </div>
    {#if r.fallos === 0}<p class="muted">Sin averías en el periodo, MTBF y MTTR no se pueden calcular.</p>{/if}
  {/snippet}
</Cargando>

<h2>Mes a mes <span class="muted sub">· últimos 12 meses</span></h2>
<Cargando promesa={evolucion}>
  {#snippet children(lista)}
    <div class="graficas">
      <LineaMes
        titulo="Disponibilidad (%)"
        unidad="%"
        maximo={100}
        minimo={Math.floor(Math.min(...lista.map((m) => m.r.disponibilidad ?? 100), 100) / 5) * 5 - 5}
        puntos={lista.map((m) => ({ clave: m.clave, etiqueta: m.etiqueta, valor: m.r.disponibilidad }))}
      />
      <ColumnasMes
        titulo="Averías"
        meses={lista.map((m) => ({ clave: m.clave, etiqueta: m.etiqueta, n: m.r.fallos }))}
      />
      <LineaMes
        titulo="MTTR (h)"
        unidad="h"
        puntos={lista.map((m) => ({ clave: m.clave, etiqueta: m.etiqueta, valor: m.r.mttr }))}
      />
      <LineaMes
        titulo="Preventivo (% de las horas de mantenimiento)"
        unidad="%"
        minimo={0}
        maximo={100}
        puntos={lista.map((m) => ({ clave: m.clave, etiqueta: m.etiqueta, valor: m.r.porcentaje_preventivo }))}
      />
    </div>
  {/snippet}
</Cargando>

<h2>Diagrama Jack-knife</h2>
<p class="muted explica">
  Cada punto es una categoría: cuántas averías ha tenido y cuánto dura cada una de media. Arriba a la derecha está lo
  que más parada causa y hay que atacar primero.
</p>
<div class="fila filtros">
  <label class="campo">
    <span>Por</span>
    <select bind:value={dimensionJk}>
      {#each Object.entries(DIMENSIONES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
    </select>
  </label>
</div>
<Cargando promesa={jk}>
  {#snippet children([n, d])}
    <Jackknife
      numero={n.barras}
      parada={d.barras}
      nombre={nombreJk}
      titulo="Averías y MTTR por {DIMENSIONES[dimensionJk].toLowerCase()}"
    />
  {/snippet}
</Cargando>

{#if !activo_id}
  <h2>Criticidad y averías</h2>
  <Cargando promesa={matriz}>
    {#snippet children(m)}
      <MatrizCriticidad maquinas={m} />
    {/snippet}
  </Cargando>
{/if}

<h2>Diagrama de Pareto</h2>
<div class="fila filtros">
  <label class="campo">
    <span>Por</span>
    <select bind:value={dimension}>
      {#each Object.entries(DIMENSIONES) as [v, n] (v)}<option value={v}>{n}</option>{/each}
    </select>
  </label>
  <label class="campo">
    <span>Medida</span>
    <select bind:value={medida}>
      {#each Object.entries(MEDIDAS) as [v, m] (v)}<option value={v}>{m.nombre}</option>{/each}
    </select>
  </label>
</div>
<Cargando promesa={pareto}>
  {#snippet children(p)}
    <Pareto
      barras={p.barras}
      unidad={MEDIDAS[medida].unidad}
      titulo="{MEDIDAS[medida].nombre} por {DIMENSIONES[dimension].toLowerCase()}"
    />
  {/snippet}
</Cargando>

<style>
  .filtros {
    margin-bottom: 16px;
  }
  .sub {
    font-weight: 400;
    font-size: 15px;
  }
  .explica {
    margin-top: -4px;
    max-width: 720px;
  }
  .graficas {
    display: grid;
    gap: 32px 48px;
    grid-template-columns: repeat(auto-fit, minmax(340px, 1fr));
  }
</style>
