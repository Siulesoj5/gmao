<script lang="ts">
  import type { Mes } from '../activos/vistas.ts';

  /**
   * Columnas de una sola serie, una por mes, con el número encima de las que no son cero. Pasando por encima se
   * resalta la columna y sale el detalle.
   */
  let { meses, titulo }: { meses: Mes[]; titulo: string } = $props();

  const ANCHO = 600;
  const ALTO = 180;
  const ABAJO = 22;
  const ARRIBA = 18;
  const maximo = $derived(Math.max(1, ...meses.map((m) => m.n)));
  const franja = $derived(ANCHO / Math.max(meses.length, 1));
  const barra = $derived(Math.min(28, franja * 0.6));
  const alto = (n: number) => ((ALTO - ABAJO - ARRIBA) * n) / maximo;
  /** Columna con el extremo de arriba redondeado (4 px) y la base recta. */
  function trazado(x: number, y: number, w: number, h: number) {
    const r = Math.min(4, h, w / 2);
    return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  }
  const total = $derived(meses.reduce((s, m) => s + m.n, 0));
</script>

<figure>
  <figcaption>{titulo}</figcaption>
  <svg viewBox="0 0 {ANCHO} {ALTO}" role="img" aria-label="{titulo}: {total} en total">
    {#if total === 0}
      <text class="vacio" x={ANCHO / 2} y={(ALTO - ABAJO) / 2} text-anchor="middle">Ninguna avería en este tiempo</text>
    {/if}
    <line class="base" x1="0" x2={ANCHO} y1={ALTO - ABAJO} y2={ALTO - ABAJO} />
    {#each meses as m, i (m.clave)}
      {@const cx = franja * i + franja / 2}
      {@const h = alto(m.n)}
      <g class="col">
        <title>{m.etiqueta} {m.clave.slice(0, 4)}: {m.n} {m.n === 1 ? 'avería' : 'averías'}</title>
        <rect class="zona" x={franja * i} y="0" width={franja} height={ALTO} />
        {#if m.n > 0}
          <path d={trazado(cx - barra / 2, ALTO - ABAJO - h, barra, h)} />
          <text class="num" x={cx} y={ALTO - ABAJO - h - 5} text-anchor="middle">{m.n}</text>
        {/if}
        <text class="eje" x={cx} y={ALTO - 6} text-anchor="middle">{m.etiqueta}</text>
      </g>
    {/each}
  </svg>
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
  .base {
    stroke: var(--linea);
    stroke-width: 1;
  }
  .zona {
    fill: transparent;
  }
  .col:hover .zona {
    fill: var(--hover);
  }
  path {
    fill: var(--serie-1);
  }
  .num {
    font-size: 12px;
    fill: var(--text);
    font-variant-numeric: tabular-nums;
  }
  .vacio {
    font-size: 14px;
    fill: var(--muted);
  }
  .eje {
    font-size: 12px;
    fill: var(--muted);
  }
</style>
