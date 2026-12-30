<script lang="ts">
  import { cifra, tramos } from './estudios.ts';

  /** Cómo se reparten las medidas, con lo que se pide a la pieza. */
  let { valores, min, max, unidad }: { valores: number[]; min: number | null; max: number | null; unidad: string } =
    $props();
  const ANCHO = 760;
  const ALTO = 200;
  const M = { arriba: 22, abajo: 26, lado: 30 };
  const ts = $derived(tramos(valores));
  const lo = $derived(Math.min(ts[0]?.desde ?? 0, min ?? Infinity));
  const hi = $derived(Math.max(ts.at(-1)?.hasta ?? 1, max ?? -Infinity));
  const alto = $derived(Math.max(1, ...ts.map((t) => t.cuantos)));
  const px = (v: number) => M.lado + ((ANCHO - 2 * M.lado) * (v - lo)) / (hi - lo || 1);
  const py = (n: number) => ALTO - M.abajo - ((ALTO - M.arriba - M.abajo) * n) / alto;
  const lineas = $derived([
    ...(min === null ? [] : [{ v: min, nombre: 'Mínimo' }]),
    ...(max === null ? [] : [{ v: max, nombre: 'Máximo' }]),
  ]);
</script>

{#if ts.length > 1}
  <figure>
    <figcaption>Cómo se reparten las medidas{unidad ? ` (${unidad})` : ''}</figcaption>
    <svg viewBox="0 0 {ANCHO} {ALTO}" role="img" aria-label="Reparto de {valores.length} medidas">
      {#each ts as t (t.desde)}
        <g>
          <title>De {cifra(t.desde)} a {cifra(t.hasta)}: {t.cuantos}</title>
          <rect
            x={px(t.desde) + 1}
            width={Math.max(1, px(t.hasta) - px(t.desde) - 2)}
            y={py(t.cuantos)}
            height={ALTO - M.abajo - py(t.cuantos)}
          />
        </g>
      {/each}
      <line class="base" x1={M.lado} x2={ANCHO - M.lado} y1={ALTO - M.abajo} y2={ALTO - M.abajo} />
      {#each lineas as l (l.nombre)}
        <line class="pide" x1={px(l.v)} x2={px(l.v)} y1={M.arriba - 4} y2={ALTO - M.abajo} />
        <text x={px(l.v)} y="13" text-anchor={px(l.v) > ANCHO / 2 ? 'end' : 'start'}>{l.nombre} {cifra(l.v)}</text>
      {/each}
      <text class="eje" x={px(ts[0]!.desde)} y={ALTO - 8} text-anchor="middle">{cifra(ts[0]!.desde)}</text>
      <text class="eje" x={px(ts.at(-1)!.hasta)} y={ALTO - 8} text-anchor="middle">{cifra(ts.at(-1)!.hasta)}</text>
    </svg>
  </figure>
{/if}

<style>
  figure {
    margin: 0 0 14px;
    overflow-x: auto;
  }
  figcaption {
    font-weight: 600;
    margin-bottom: 4px;
  }
  svg {
    display: block;
    width: 100%;
    min-width: 480px;
    height: auto;
  }
  rect {
    fill: var(--serie-1);
  }
  .base {
    stroke: var(--border);
  }
  .pide {
    stroke: var(--danger);
    stroke-width: 1.5;
    stroke-dasharray: 6 4;
  }
  text {
    font-size: 12px;
    fill: var(--text);
  }
  .eje {
    fill: var(--muted);
  }
</style>
