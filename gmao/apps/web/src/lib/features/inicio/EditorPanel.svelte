<script lang="ts">
  import Icono from '#lib/features/marco/Icono.svelte';
  import {
    type Bloque,
    BLOQUES,
    MODELOS,
    type Modelo,
    mover,
    piezasDeModelo,
    type Pieza,
    type Tamano,
    TAMANOS,
  } from './panel.ts';

  /** Qué sale en el panel, en qué orden y a qué ancho. */
  let {
    piezas = $bindable(),
    disponibles,
    puedeFijar = false,
  }: {
    piezas: Pieza[];
    disponibles: readonly Bloque[];
    /** La organización puede decir que una pieza no se quite. */
    puedeFijar?: boolean;
  } = $props();
  const faltan = $derived(disponibles.filter((b) => !piezas.some((x) => x.bloque === b)));
  const cambiar = (i: number, c: Partial<Pieza>) => (piezas = piezas.map((x, j) => (j === i ? { ...x, ...c } : x)));
</script>

<p class="modelos">
  <span>Empezar por uno ya hecho:</span>
  {#each Object.entries(MODELOS) as [m, x] (m)}
    {@const suyas = piezasDeModelo(m as Modelo, disponibles)}
    {#if suyas.length > 1}<button class="btn sutil" type="button" onclick={() => (piezas = suyas)}>
        {x.nombre}
      </button>{/if}
  {/each}
</p>
<ol>
  {#each piezas as p, i (p.bloque)}
    {@const b = BLOQUES[p.bloque]}
    <li>
      <span class="que">
        <Icono nombre={b.icono} tamano={17} />
        <span><b>{b.nombre}</b><small class="muted">{b.que}</small></span>
      </span>
      <span class="botones">
        <select
          aria-label="Ancho de {b.nombre}"
          value={p.tamano}
          onchange={(e) => cambiar(i, { tamano: e.currentTarget.value as Tamano })}
        >
          {#each Object.entries(TAMANOS) as [v, n] (v)}<option value={v}>{n}</option>{/each}
        </select>
        <button
          class="btn sutil"
          type="button"
          disabled={i === 0}
          aria-label="Subir {b.nombre}"
          onclick={() => (piezas = mover(piezas, i, -1))}
        >
          <Icono nombre="arrow-up" tamano={16} />
        </button>
        <button
          class="btn sutil"
          type="button"
          disabled={i === piezas.length - 1}
          aria-label="Bajar {b.nombre}"
          onclick={() => (piezas = mover(piezas, i, 1))}
        >
          <Icono nombre="arrow-down" tamano={16} />
        </button>
        {#if puedeFijar}
          <label class="casilla" title="Cada persona lo puede mover, pero no quitar">
            <input type="checkbox" checked={p.fijo} onchange={(e) => cambiar(i, { fijo: e.currentTarget.checked })} />
            Fijo
          </label>
        {/if}
        {#if p.fijo && !puedeFijar}
          <span class="fijo muted" title="Lo ha puesto tu organización y no se puede quitar">
            <Icono nombre="lock" tamano={15} />Fijo
          </span>
        {:else}
          <button
            class="btn sutil"
            type="button"
            disabled={piezas.length === 1}
            aria-label="Quitar {b.nombre}"
            onclick={() => (piezas = piezas.filter((x) => x !== p))}
          >
            <Icono nombre="x" tamano={16} />
          </button>
        {/if}
      </span>
    </li>
  {/each}
</ol>
{#if faltan.length}
  <p class="anadir">
    {#each faltan as b (b)}
      <button
        class="btn"
        type="button"
        title={BLOQUES[b].que}
        onclick={() => (piezas = [...piezas, { bloque: b, tamano: BLOQUES[b].tamano, fijo: false }])}
      >
        <Icono nombre="plus" tamano={15} />{BLOQUES[b].nombre}
      </button>
    {/each}
  </p>
{/if}

<style>
  .modelos {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    margin: 14px 0 4px;
  }
  ol {
    list-style: none;
    padding: 0;
    margin: 0 0 14px;
    max-width: 860px;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 6px 16px;
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
  .que {
    display: inline-flex;
    align-items: center;
    gap: 10px;
  }
  .que span {
    display: grid;
  }
  .botones {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
  }
  .botones select {
    min-width: 140px;
  }
  .fijo,
  .casilla {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 0 8px;
  }
  .anadir {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
</style>
