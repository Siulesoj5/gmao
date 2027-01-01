<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import {
    conNombre,
    DIMENSIONES,
    type Dimension,
    filtrar,
    type Pendiente,
    TIPOS,
  } from '#lib/features/calidad/panel.ts';
  import Pareto from '#lib/features/indicadores/Pareto.svelte';
  import CabeceraCalidad from '#lib/features/mejora/CabeceraCalidad.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { descargarCsv, fecha } from '#lib/ui/formato.ts';

  /** Lo pendiente de calidad, venga de donde venga, y de dónde salen las no conformidades. */
  const sesion = leerSesion();
  const yo = sesion.yo!.id;
  let meses = $state(12);
  let dimension = $state<Dimension>('origen');
  let tipo = $state<Pendiente['tipo'] | ''>('');
  let mio = $state(false);
  let prisa = $state(false);
  const datos = $derived(api('GET', '/api/calidad', { query: { meses } }));

  const enlace = (x: Pendiente): string => {
    const id = String(x.de?.id ?? x.id);
    switch (x.de?.tipo ?? x.tipo) {
      case 'no_conformidad':
        return resolve('/no-conformidades/[id]', { id });
      case 'proyecto':
        return resolve('/proyectos/[id]', { id });
      case 'analisis':
        return resolve('/mejora/[id]', { id });
      case 'auditoria':
        return resolve('/auditorias/[id]', { id });
      case 'control':
        return resolve('/controles/[id]', { id });
      case 'aparato':
        return resolve('/instrumentos/[id]', { id });
      case 'riesgo':
        return resolve('/sistema-calidad/riesgos/[id]', { id });
      case 'revision':
        return resolve('/sistema-calidad/revisiones/[id]', { id });
      case 'externalizacion':
        return resolve('/proveedores/revisiones/[id]', { id });
      case 'objetivo':
        return `${resolve('/sistema-calidad')}?ver=objetivos`;
      case 'requisito':
        return `${resolve('/sistema-calidad')}?ver=requisitos`;
      case 'certificado':
        return `${resolve('/autoevaluacion')}?ver=fuera`;
      case 'autoevaluacion':
        return resolve('/autoevaluacion/[id]', { id });
      case 'amfe':
        return resolve('/amfe/[id]', { id });
      case 'proveedor':
        return resolve('/proveedores/[id]', { id });
      default:
        return `${resolve('/mejora')}?pestana=acciones`;
    }
  };
  const descargar = (l: readonly Pendiente[], hoy: string) =>
    descargarCsv(
      `calidad-pendiente-${hoy}.csv`,
      ['Tipo', 'Qué', 'Cómo está', 'Fecha límite', 'Corre prisa', 'Quién', 'Organización', 'Sacado el'],
      l.map((x) => [
        ...[TIPOS[x.tipo].uno, x.titulo, x.que, x.fecha ?? '', x.prisa ? 'Sí' : 'No', x.responsable ?? ''],
        ...[sesion.yo?.organizacion?.nombre ?? '', hoy],
      ]),
    );
</script>

<CabeceraCalidad actual="panel">
  {#snippet herramientas()}
    <a class="btn" href={resolve('/calidad/areas')}>Áreas</a>
    {#if sesion.puede('maestros.gestionar')}
      <a class="btn" href={resolve('/calidad/numeracion')}>Cómo se numera</a>
    {/if}
  {/snippet}
</CabeceraCalidad>
<Cargando promesa={datos}>
  {#snippet children(d)}
    {@const visibles = filtrar(d.pendientes, { tipo, mio, prisa }, yo)}
    {@const tipos = (Object.keys(TIPOS) as Pendiente['tipo'][]).filter((t) => d.pendientes.some((x) => x.tipo === t))}
    <p class="resumen">
      <span><b>{d.pendientes.length}</b> {d.pendientes.length === 1 ? 'cosa pendiente' : 'cosas pendientes'}</span>
      <span class:alerta={d.pendientes.some((x) => x.prisa)}>
        <b>{d.pendientes.filter((x) => x.prisa).length}</b> con prisa
      </span>
      <span><b>{d.pendientes.filter((x) => x.responsable_id === null).length}</b> sin nadie que lo lleve</span>
    </p>
    {#if d.pendientes.length}
      <div class="fila filtros">
        <select aria-label="Qué se ve" bind:value={tipo}>
          <option value="">Todo</option>
          {#each tipos as t (t)}
            <option value={t}>{TIPOS[t].varios} ({d.pendientes.filter((x) => x.tipo === t).length})</option>
          {/each}
        </select>
        <label><input type="checkbox" bind:checked={prisa} /> Solo lo que corre prisa</label>
        <label><input type="checkbox" bind:checked={mio} /> Solo lo mío</label>
        <button class="btn sutil" type="button" disabled={!visibles.length} onclick={() => descargar(visibles, d.hoy)}>
          Descargar
        </button>
      </div>
    {/if}
    {#if visibles.length}
      <div class="tabla-ancha">
        <table>
          <thead><tr><th>Qué</th><th>Cómo está</th><th>Antes del</th><th>Quién</th></tr></thead>
          <tbody>
            {#each visibles as x (`${x.tipo}:${x.id}:${x.que}`)}
              <tr>
                <td>
                  <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- sale de resolve() -->
                  <a href={enlace(x)}>{x.titulo}</a>
                  <span class="sub">{TIPOS[x.tipo].uno}</span>
                </td>
                <td><span class="chapa {x.prisa ? 'alerta' : ''}">{x.que}</span></td>
                <td class:tarde={x.fecha !== null && x.fecha < d.hoy}>{x.fecha ? fecha(x.fecha) : '—'}</td>
                <td>{x.responsable ?? '—'}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <p class="muted">{d.pendientes.length ? 'No hay nada así.' : 'No hay nada pendiente.'}</p>
    {/if}

    <h2>De dónde vienen las no conformidades</h2>
    <div class="fila filtros">
      <select aria-label="Cómo se agrupan" bind:value={dimension}>
        {#each Object.entries(DIMENSIONES) as [k, n] (k)}<option value={k}>{n}</option>{/each}
      </select>
      <select aria-label="Cuánto tiempo" bind:value={meses}>
        {#each [3, 6, 12, 24] as m (m)}<option value={m}>Últimos {m} meses</option>{/each}
      </select>
    </div>
    <Pareto
      barras={conNombre(d.pareto[dimension], dimension)}
      unidad="No conformidades"
      titulo="{DIMENSIONES[dimension]}, del {fecha(d.desde)} al {fecha(d.hoy)}"
      vacio="No hay ninguna en este tiempo."
    />
  {/snippet}
</Cargando>

<style>
  .filtros {
    flex-wrap: wrap;
    margin: 0 0 14px;
  }
  .sub {
    display: block;
    color: var(--muted);
    font-size: 13px;
  }
  .tarde {
    color: var(--danger);
  }
</style>
