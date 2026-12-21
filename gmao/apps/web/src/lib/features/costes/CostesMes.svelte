<script lang="ts">
  import { milesCorto } from '#lib/features/costes/resumen.ts';
  import { euros } from '#lib/ui/formato.ts';

  /**
   * Gasto de cada mes en columnas apiladas (mano de obra, repuestos y otros materiales, servicios externos), con el
   * presupuesto mensual en discontinuo rojo. Los meses que aún no han acabado van más claros. Pasando por encima de
   * un mes sale el detalle.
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
  let { meses, mesActual = 12 }: { meses: Mes[]; mesActual?: number } = $props();
  const NOMBRES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const ANCHO = 900;
  const ALTO = 260;
  const ABAJO = 26;
  const ARRIBA = 14;
  const IZQUIERDA = 48;
  const presupuesto = $derived(meses[0]?.presupuesto ?? 0);
  // La escala sube a un número redondo por encima del mes más alto y del presupuesto.
  const paso = $derived.by(() => {
    const max = Math.max(1, presupuesto, ...meses.map((m) => m.total));
    const bruto = max / 3;
    const potencia = 10 ** Math.floor(Math.log10(bruto));
    return [1, 2, 2.5, 5, 10].map((k) => k * potencia).find((p) => p >= bruto) ?? bruto;
  });
  const tope = $derived(paso * 3);
  const franja = (ANCHO - IZQUIERDA) / 12;
  const barra = franja * 0.62;
  const y = (v: number) => ALTO - ABAJO - ((ALTO - ABAJO - ARRIBA) * v) / tope;
  const alto = (v: number) => ((ALTO - ABAJO - ARRIBA) * v) / tope;
  const vacio = $derived(!presupuesto && meses.every((m) => m.total <= 0));
</script>

<figure>
  <figcaption class="cabeza">
    <span class="titulo">Gasto por mes</span>
    <span class="leyenda">
      <span><i class="s1"></i>Mano de obra</span>
      <span><i class="s3"></i>Repuestos y materiales</span>
      <span><i class="s2"></i>Servicios externos</span>
    </span>
  </figcaption>
  {#if vacio}
    <p class="muted vacio">Sin gastos apuntados ni presupuesto en este año.</p>
  {:else}
    <svg viewBox="0 0 {ANCHO} {ALTO}" role="img" aria-label="Gasto de mantenimiento por mes">
      {#each [0, 1, 2, 3] as k (k)}
        <line class="rejilla" x1={IZQUIERDA} x2={ANCHO} y1={y(k * paso)} y2={y(k * paso)} />
        <text class="eje" x={IZQUIERDA - 8} y={y(k * paso) + 4} text-anchor="end">{milesCorto(k * paso)}</text>
      {/each}
      {#each meses as m, i (m.mes)}
        {@const x = IZQUIERDA + franja * i + (franja - barra) / 2}
        {@const materiales = m.repuestos + m.otros_materiales}
        <g class="col" class:futuro={i + 1 >= mesActual}>
          <title>
            {NOMBRES[i]}: {euros(m.total)} (mano de obra {euros(m.mano_obra)}, repuestos y materiales {euros(
              materiales,
            )}, servicios externos {euros(m.externo)}){presupuesto ? ` · presupuesto ${euros(m.presupuesto)}` : ''}
          </title>
          <rect class="zona" x={IZQUIERDA + franja * i} y="0" width={franja} height={ALTO - ABAJO} />
          <rect class="s1" {x} y={y(m.mano_obra)} width={barra} height={alto(m.mano_obra)} />
          <rect class="s3" {x} y={y(m.mano_obra + materiales)} width={barra} height={alto(materiales)} />
          <rect class="s2" {x} y={y(m.total)} width={barra} height={alto(m.externo)} />
          <text class="eje" x={x + barra / 2} y={ALTO - 6} text-anchor="middle">{NOMBRES[i]}</text>
        </g>
      {/each}
      {#if presupuesto}
        <line class="referencia" x1={IZQUIERDA} x2={ANCHO} y1={y(presupuesto)} y2={y(presupuesto)} />
        <text class="ref-texto" x={ANCHO - 2} y={y(presupuesto) - 6} text-anchor="end">
          presupuesto mensual {milesCorto(presupuesto)}
        </text>
      {/if}
    </svg>
  {/if}
</figure>

<style>
  figure {
    margin: 0;
  }
  .cabeza {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 6px 16px;
    margin-bottom: 8px;
  }
  .titulo {
    font-weight: 600;
  }
  .leyenda {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 16px;
    font-size: 13px;
    color: var(--muted);
  }
  .leyenda span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .leyenda i {
    width: 10px;
    height: 10px;
    border-radius: 2px;
    display: inline-block;
  }
  i.s1,
  rect.s1 {
    background: var(--serie-1);
    fill: var(--serie-1);
  }
  i.s3,
  rect.s3 {
    background: var(--serie-3);
    fill: var(--serie-3);
  }
  i.s2,
  rect.s2 {
    background: var(--serie-2);
    fill: var(--serie-2);
  }
  .futuro rect:not(.zona) {
    opacity: 0.55;
  }
  svg {
    width: 100%;
    height: auto;
    display: block;
  }
  .vacio {
    margin: 0;
    padding: 24px 12px;
    text-align: center;
  }
  .rejilla {
    stroke: var(--border);
  }
  .zona {
    fill: transparent;
  }
  .col:hover .zona {
    fill: var(--hover);
  }
  .referencia {
    stroke: var(--danger);
    stroke-width: 1.5;
    stroke-dasharray: 5 4;
  }
  .ref-texto {
    fill: var(--danger);
    font-size: 12.5px;
  }
  .eje {
    font-size: 12.5px;
    fill: var(--muted);
    font-variant-numeric: tabular-nums;
  }
</style>
