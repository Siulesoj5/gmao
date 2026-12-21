<script lang="ts">
  import { trazadoBarra } from './grafica.ts';
  import { marcasLineales } from './serie.ts';

  /**
   * Una columna por mes con el eje de valores a la izquierda y, si se da, el objetivo como una línea roja de trazos.
   * El eje puede empezar por encima de cero (la disponibilidad se mueve entre 95 y 100 %), y lo dice la marca de abajo.
   */
  let {
    meses,
    color = 'var(--accent)',
    unidad = '',
    objetivo,
    minimo,
  }: {
    meses: readonly { clave: string; etiqueta: string; valor: number | null }[];
    color?: string;
    unidad?: string;
    objetivo?: number;
    /** Dónde empieza el eje. Sin darlo, en cero. */
    minimo?: number;
  } = $props();

  const ANCHO = 560;
  const ALTO = 220;
  const M = { arriba: 12, abajo: 24, izquierda: 34, derecha: 6 };
  const valores = $derived(meses.map((m) => m.valor).filter((v): v is number => v !== null));
  const bajo = $derived(minimo ?? 0);
  const alto = $derived.by(() => {
    const max = Math.max(bajo + 1, objetivo ?? 0, ...valores);
    const marcas = marcasLineales(bajo, max * 1.05, 2);
    return Math.max(marcas.at(-1) ?? max, max);
  });
  const marcas = $derived(marcasLineales(bajo, alto, 2));
  const y = (v: number) =>
    ALTO - M.abajo - ((Math.max(v, bajo) - bajo) / (alto - bajo || 1)) * (ALTO - M.abajo - M.arriba);
  const franja = $derived((ANCHO - M.izquierda - M.derecha) / Math.max(meses.length, 1));
  const grosor = $derived(Math.min(30, franja * 0.55));
  const fmt = (v: number) => v.toLocaleString('es-ES', { maximumFractionDigits: 1 });
</script>

<svg
  viewBox="0 0 {ANCHO} {ALTO}"
  role="img"
  aria-label={meses
    .map((m) => `${m.etiqueta}: ${m.valor === null ? 'sin datos' : `${fmt(m.valor)} ${unidad}`}`)
    .join(', ')}
>
  {#each marcas as v (v)}
    <line class="rejilla" x1={M.izquierda} x2={ANCHO - M.derecha} y1={y(v)} y2={y(v)} />
    <text class="eje" x={M.izquierda - 8} y={y(v) + 4} text-anchor="end">{fmt(v)}</text>
  {/each}
  {#each meses as m, i (m.clave)}
    {@const cx = M.izquierda + franja * i + franja / 2}
    {#if m.valor !== null && m.valor > bajo}
      <path d={trazadoBarra(cx - grosor / 2, y(m.valor), grosor, ALTO - M.abajo - y(m.valor))} style:fill={color}>
        <title>{m.etiqueta} {m.clave.slice(0, 4)}: {fmt(m.valor)} {unidad}</title>
      </path>
    {/if}
    <text class="eje" x={cx} y={ALTO - 6} text-anchor="middle">{m.etiqueta}</text>
  {/each}
  {#if objetivo !== undefined}
    <line class="objetivo" x1={M.izquierda} x2={ANCHO - M.derecha} y1={y(objetivo)} y2={y(objetivo)} />
    <text class="rotulo" x={ANCHO - M.derecha - 2} y={y(objetivo) - 5} text-anchor="end">
      objetivo {fmt(objetivo)}
      {unidad}
    </text>
  {/if}
</svg>

<style>
  svg {
    width: 100%;
    height: auto;
    display: block;
  }
  .rejilla {
    stroke: var(--border);
  }
  .eje {
    font-size: 11px;
    fill: var(--muted);
  }
  .objetivo {
    stroke: var(--danger);
    stroke-width: 1.5;
    stroke-dasharray: 5 4;
  }
  .rotulo {
    font-size: 11px;
    fill: var(--danger);
    paint-order: stroke;
    stroke: var(--hoja);
    stroke-width: 3px;
  }
</style>
