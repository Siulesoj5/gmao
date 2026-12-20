<script lang="ts">
  import { euros } from '#lib/ui/formato.ts';

  /**
   * Gasto real de cada mes en columnas, con el presupuesto mensual como línea de referencia. Pasando por encima de un
   * mes sale el detalle por partidas.
   */
  type Mes = {
    mes: string;
    mano_obra: number;
    repuestos: number;
    otros_materiales: number;
    externo: number;
    total: number;
    presupuesto: number;
  };
  let { meses }: { meses: Mes[] } = $props();
  const NOMBRES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const ANCHO = 600;
  const ALTO = 200;
  const ABAJO = 22;
  const ARRIBA = 20;
  const maximo = $derived(Math.max(1, ...meses.map((m) => Math.max(m.total, m.presupuesto))));
  const franja = $derived(ANCHO / 12);
  const barra = $derived(Math.min(28, franja * 0.6));
  const y = (v: number) => ALTO - ABAJO - ((ALTO - ABAJO - ARRIBA) * v) / maximo;
  const presupuesto = $derived(meses[0]?.presupuesto ?? 0);
  const vacio = $derived(!presupuesto && meses.every((m) => m.total <= 0));
  function trazado(x: number, top: number, w: number, h: number) {
    const r = Math.min(4, h, w / 2);
    return `M${x},${top + h}V${top + r}Q${x},${top} ${x + r},${top}H${x + w - r}Q${x + w},${top} ${x + w},${top + r}V${top + h}Z`;
  }
  const corto = (v: number) => (v >= 1000 ? `${Math.round(v / 100) / 10} k` : String(Math.round(v)));
</script>

<figure>
  <figcaption>Gasto de cada mes{presupuesto ? ' frente al presupuesto' : ''}</figcaption>
  {#if vacio}
    <p class="muted vacio">Sin gastos apuntados ni presupuesto en este año.</p>
  {:else}
    <svg viewBox="0 0 {ANCHO} {ALTO}" role="img" aria-label="Gasto de mantenimiento por mes">
      <line class="base" x1="0" x2={ANCHO} y1={ALTO - ABAJO} y2={ALTO - ABAJO} />
      {#each meses as m, i (m.mes)}
        {@const cx = franja * i + franja / 2}
        {@const top = y(m.total)}
        <g class="col">
          <title>
            {NOMBRES[i]}: {euros(m.total)} (mano de obra {euros(m.mano_obra)}, repuestos {euros(m.repuestos)}, otros
            {euros(m.otros_materiales)}, externo {euros(m.externo)}){presupuesto
              ? ` · presupuesto ${euros(m.presupuesto)}`
              : ''}
          </title>
          <rect class="zona" x={franja * i} y="0" width={franja} height={ALTO} />
          {#if m.total > 0}
            <path
              class:pasa={presupuesto > 0 && m.total > m.presupuesto}
              d={trazado(cx - barra / 2, top, barra, ALTO - ABAJO - top)}
            />
            <text class="num" x={cx} y={top - 5} text-anchor="middle">{corto(m.total)}</text>
          {/if}
          <text class="eje" x={cx} y={ALTO - 6} text-anchor="middle">{NOMBRES[i]}</text>
        </g>
      {/each}
      {#if presupuesto}
        <line class="referencia" x1="0" x2={ANCHO} y1={y(presupuesto)} y2={y(presupuesto)} />
        <text class="eje" x={ANCHO - 4} y={y(presupuesto) - 5} text-anchor="end">
          Presupuesto {euros(presupuesto)}/mes
        </text>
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
  /* Con tope de ancho para que en pantallas grandes la gráfica y sus letras no crezcan sin medida. */
  svg {
    width: 100%;
    max-width: 760px;
    height: auto;
    display: block;
  }
  .vacio {
    margin: 0;
    padding: 24px 12px;
    text-align: center;
    border: 1px dashed var(--linea);
    border-radius: var(--radius);
  }
  .base {
    stroke: var(--linea);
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
  path.pasa {
    fill: var(--serie-2);
  }
  .referencia {
    stroke: var(--text);
    stroke-width: 1.5;
    stroke-dasharray: 5 4;
  }
  .num,
  .eje {
    font-size: 12px;
    font-variant-numeric: tabular-nums;
  }
  .num {
    fill: var(--text);
  }
  .eje {
    fill: var(--muted);
  }
</style>
