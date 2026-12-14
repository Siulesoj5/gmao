<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import Indicador from '#lib/features/indicadores/Indicador.svelte';
  import Pareto from '#lib/features/indicadores/Pareto.svelte';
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
</style>
