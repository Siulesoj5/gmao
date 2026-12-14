<script lang="ts">
  import { marcasLineales } from './serie.ts';

  /**
   * Línea de una sola serie, un punto por mes. Los meses sin dato (null) cortan la línea. El último valor va escrito
   * junto al punto; los demás salen al pasar por encima.
   */
  let {
    puntos,
    titulo,
    unidad,
    minimo = null,
    maximo = null,
  }: {
    puntos: { clave: string; etiqueta: string; valor: number | null }[];
    titulo: string;
    unidad: string;
    minimo?: number | null;
    maximo?: number | null;
  } = $props();

  const ANCHO = 600;
  const ALTO = 200;
  const M = { arriba: 16, derecha: 48, abajo: 24, izquierda: 44 };
  const valores = $derived(puntos.map((p) => p.valor).filter((v): v is number => v !== null));
  const lo = $derived(minimo ?? Math.floor(Math.min(...valores, 0)));
  const hi = $derived(maximo ?? Math.max(...valores, lo + 1));
  const marcas = $derived(marcasLineales(lo, hi, 4));
  const tope = $derived(Math.max(hi, marcas.at(-1) ?? hi));
  const franja = $derived((ANCHO - M.izquierda - M.derecha) / Math.max(puntos.length, 1));
  const px = (i: number) => M.izquierda + franja * i + franja / 2;
  const py = (v: number) => M.arriba + (ALTO - M.arriba - M.abajo) * (1 - (v - lo) / (tope - lo || 1));
  /** Tramos continuos de la línea (se cortan donde falta el dato). */
  const tramos = $derived.by(() => {
    const t: string[] = [];
    let actual: string[] = [];
    puntos.forEach((p, i) => {
      if (p.valor === null) {
        if (actual.length) t.push(actual.join(' '));
        actual = [];
      } else actual.push(`${px(i)},${py(p.valor)}`);
    });
    if (actual.length) t.push(actual.join(' '));
    return t;
  });
  const fmt = (v: number) => v.toLocaleString('es-ES', { maximumFractionDigits: 1 });
  const ultimo = $derived(puntos.findLastIndex((p) => p.valor !== null));
</script>

<figure>
  <figcaption>{titulo}</figcaption>
  {#if valores.length === 0}
    <p class="muted">Sin datos en este periodo.</p>
  {:else}
    <svg viewBox="0 0 {ANCHO} {ALTO}" role="img" aria-label={titulo}>
      {#each marcas as v (v)}
        <line class="rejilla-linea" x1={M.izquierda} x2={ANCHO - M.derecha} y1={py(v)} y2={py(v)} />
        <text class="eje" x={M.izquierda - 6} y={py(v) + 4} text-anchor="end">{fmt(v)}</text>
      {/each}
      {#each tramos as t (t)}<polyline points={t} />{/each}
      {#each puntos as p, i (p.clave)}
        <g class="mes">
          <title>
            {p.etiqueta}
            {p.clave.slice(0, 4)}: {p.valor === null ? 'sin dato' : `${fmt(p.valor)} ${unidad}`}
          </title>
          <rect class="zona" x={px(i) - franja / 2} y="0" width={franja} height={ALTO} />
          {#if p.valor !== null}<circle cx={px(i)} cy={py(p.valor)} r="4" />{/if}
          <text class="eje" x={px(i)} y={ALTO - 6} text-anchor="middle">{p.etiqueta}</text>
        </g>
      {/each}
      {#if ultimo >= 0}
        <text class="ultimo" x={px(ultimo) + 8} y={py(puntos[ultimo]!.valor!) + 4}>{fmt(puntos[ultimo]!.valor!)}</text>
      {/if}
    </svg>
  {/if}
</figure>

<style>
  figure {
    margin: 0;
  }
  figcaption {
    font-weight: 600;
    margin-bottom: 8px;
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
  polyline {
    fill: none;
    stroke: var(--serie-1);
    stroke-width: 2;
    stroke-linejoin: round;
  }
  circle {
    fill: var(--serie-1);
    stroke: var(--bg);
    stroke-width: 2;
  }
  .zona {
    fill: transparent;
  }
  .mes:hover .zona {
    fill: var(--hover);
  }
  .eje {
    font-size: 12px;
    fill: var(--muted);
  }
  .ultimo {
    font-size: 12px;
    font-weight: 600;
    fill: var(--text);
  }
</style>
