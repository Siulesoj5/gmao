<script lang="ts">
  import { geometriaPareto, MEDIDAS, recortar, vitales, type BarraPareto } from './grafica.ts';

  /**
   * Diagrama de Pareto: barras (% de cada categoría) y línea (% acumulado) sobre un mismo eje de 0 a 100 %.
   * Al pasar por encima (o con el teclado) sale el detalle; y siempre se puede ver como tabla.
   */
  let {
    barras,
    unidad,
    titulo,
    vacio = 'No hay averías en este periodo.',
  }: { barras: BarraPareto[]; unidad: string; titulo: string; vacio?: string } = $props();

  const g = $derived(geometriaPareto(barras));
  const n80 = $derived(vitales(barras));
  let activa = $state<number | null>(null);
  let tabla = $state(false);
  const detalle = $derived(activa === null ? undefined : g.barras[activa]);
  const fmt = (v: number) => v.toLocaleString('es-ES', { maximumFractionDigits: 2 });
</script>

<figure class="panel">
  <figcaption class="fila">
    <strong>{titulo}</strong>
    <span class="leyenda"><i class="muestra barra"></i> % del total</span>
    <span class="leyenda"><i class="muestra linea"></i> % acumulado</span>
    <button class="btn sutil" type="button" onclick={() => (tabla = !tabla)}>
      {tabla ? 'Ver gráfica' : 'Ver como tabla'}
    </button>
  </figcaption>

  {#if barras.length === 0}
    <p class="muted">{vacio}</p>
  {:else if tabla}
    <table>
      <thead>
        <tr>
          <th>Categoría</th><th class="num">{unidad}</th><th class="num">% del total</th><th class="num">
            % acumulado
          </th>
        </tr>
      </thead>
      <tbody>
        {#each barras as b (b.clave)}
          <tr>
            <td>{b.clave}</td><td class="num">{fmt(b.valor)}</td><td class="num">{fmt(b.porcentaje)} %</td><td
              class="num"
            >
              {fmt(b.acumulado)} %
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <div class="lienzo">
      <svg
        viewBox="0 0 {MEDIDAS.ancho} {MEDIDAS.alto}"
        role="group"
        aria-label="{titulo}: {n80} de {barras.length} categorías suman el 80 %"
      >
        {#each g.marcas as m (m.valor)}
          <line class="rejilla-linea" x1={g.izquierda} x2={g.derecha} y1={m.y} y2={m.y} />
          <text class="eje" x={g.izquierda - 6} y={m.y + 4} text-anchor="end">{m.valor} %</text>
        {/each}
        {#each g.barras as b, i (b.clave)}
          <path class="barra" class:apagada={activa !== null && activa !== i} d={b.path} />
          <text class="eje" x={b.cx} y={g.base + 16} text-anchor="middle">{recortar(b.clave, b.franja.ancho)}</text>
        {/each}
        <line class="ref" x1={g.izquierda} x2={g.derecha} y1={g.y80} y2={g.y80} />
        <text class="eje" x={g.derecha + 4} y={g.y80 + 4}>80 %</text>
        <polyline class="acumulado" points={g.linea} />
        {#each g.barras as b (b.clave)}
          <circle class="punto" cx={b.cx} cy={b.cy} r="4" />
        {/each}
        {#each g.barras as b, i (b.clave)}
          <rect
            class="zona"
            x={b.franja.x}
            y={0}
            width={b.franja.ancho}
            height={g.base}
            tabindex="0"
            role="button"
            aria-label="{b.clave}: {fmt(b.valor)} {unidad}, {fmt(b.porcentaje)} %, acumulado {fmt(b.acumulado)} %"
            onpointerenter={() => (activa = i)}
            onpointerleave={() => (activa = null)}
            onfocus={() => (activa = i)}
            onblur={() => (activa = null)}
          />
        {/each}
      </svg>
      {#if detalle}
        {@const b = detalle}
        <div class="detalle" style:left="{(100 * b.cx) / MEDIDAS.ancho}%" style:top="{(100 * b.y) / MEDIDAS.alto}%">
          <strong>{b.clave}</strong>
          <div>{fmt(b.valor)} {unidad} · {fmt(b.porcentaje)} %</div>
          <div class="muted">Acumulado: {fmt(b.acumulado)} %</div>
        </div>
      {/if}
    </div>
    <p class="muted nota">
      {n80} de {barras.length}
      {barras.length === 1 ? 'categoría suma' : 'categorías suman'} el 80 % del total: son las primeras que conviene atacar.
    </p>
  {/if}
</figure>

<style>
  figure {
    margin: 0 0 16px;
  }
  figcaption {
    margin-bottom: 8px;
  }
  .leyenda {
    font-size: 13px;
    color: var(--muted);
    display: inline-flex;
    gap: 6px;
    align-items: center;
  }
  .muestra {
    display: inline-block;
    width: 12px;
    height: 12px;
    border-radius: 3px;
    background: var(--serie-1);
  }
  .muestra.linea {
    height: 2px;
    border-radius: 0;
    background: var(--serie-2);
  }
  .lienzo {
    position: relative;
  }
  svg {
    width: 100%;
    height: auto;
    display: block;
  }
  .rejilla-linea {
    stroke: var(--border);
    stroke-width: 1;
  }
  .eje {
    fill: var(--muted);
    font-size: 12px;
  }
  .barra {
    fill: var(--serie-1);
    transition: opacity 0.15s;
  }
  .barra.apagada {
    opacity: 0.45;
  }
  .ref {
    stroke: var(--muted);
    stroke-width: 1.5;
    stroke-dasharray: 6 4;
  }
  .acumulado {
    fill: none;
    stroke: var(--serie-2);
    stroke-width: 2;
    stroke-linejoin: round;
  }
  .punto {
    fill: var(--serie-2);
    stroke: var(--panel);
    stroke-width: 2;
  }
  .zona {
    fill: transparent;
    outline: none;
    cursor: default;
  }
  .zona:focus-visible {
    stroke: var(--accent);
    stroke-width: 2;
  }
  .detalle {
    position: absolute;
    transform: translate(-50%, calc(-100% - 10px));
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    box-shadow: var(--shadow-lg);
    padding: 8px 10px;
    font-size: 13px;
    pointer-events: none;
    white-space: nowrap;
  }
  .nota {
    margin: 8px 0 0;
    font-size: 13px;
  }
</style>
