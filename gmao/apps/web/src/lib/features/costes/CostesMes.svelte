<script lang="ts">
  import { milesCorto, pasoRedondo } from '#lib/features/costes/resumen.ts';
  import { eurosRedondos as euros } from '#lib/ui/formato.ts';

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
  let {
    meses,
    mesActual = 12,
    titulo = 'Gasto por mes',
    alto: ALTO = 200,
  }: { meses: Mes[]; mesActual?: number; titulo?: string; alto?: number } = $props();
  const NOMBRES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  // Se dibuja al ancho real de su sitio: así la letra de los ejes no crece con la pantalla.
  let ANCHO = $state(0);
  const ABAJO = 26;
  const ARRIBA = 14;
  const IZQUIERDA = 48;
  const presupuesto = $derived(Math.max(0, ...meses.map((m) => m.presupuesto)));
  /** ¿Toca lo mismo todos los meses? Con céntimos de diferencia, también. */
  const iguales = $derived(meses.every((m) => presupuesto - m.presupuesto < 1));
  // La escala sube a un número redondo por encima del mes más alto y del presupuesto.
  const paso = $derived(pasoRedondo(Math.max(presupuesto, ...meses.map((m) => m.total)), 3));
  const tope = $derived(paso * 3);
  const franja = $derived((ANCHO - IZQUIERDA) / 12);
  const barra = $derived(Math.min(36, franja * 0.55));
  const y = (v: number) => ALTO - ABAJO - ((ALTO - ABAJO - ARRIBA) * v) / tope;
  const alto = (v: number) => ((ALTO - ABAJO - ARRIBA) * v) / tope;
  const vacio = $derived(!presupuesto && meses.every((m) => m.total <= 0));
  // Lo de cada tipo en el año, para la leyenda: un tipo sin nada sale apagado, para que se entienda que no hay barra.
  const suma = (f: (m: Mes) => number) => meses.reduce((s, m) => s + f(m), 0);
  const series = $derived([
    { clase: 's1', nombre: 'Mano de obra', total: suma((m) => m.mano_obra) },
    { clase: 's3', nombre: 'Repuestos y materiales', total: suma((m) => m.repuestos + m.otros_materiales) },
    { clase: 's2', nombre: 'Servicios externos', total: suma((m) => m.externo) },
  ]);
</script>

<figure bind:clientWidth={ANCHO}>
  <figcaption class="cabeza">
    <span class="titulo">{titulo}</span>
    <span class="leyenda">
      {#each series as s (s.clase)}
        <span class:cero={s.total <= 0}><i class={s.clase}></i>{s.nombre} · {euros(s.total)}</span>
      {/each}
    </span>
  </figcaption>
  {#if vacio}
    <p class="muted vacio">Sin gastos apuntados ni presupuesto en este año.</p>
  {:else if ANCHO > 0}
    <svg width={ANCHO} height={ALTO} role="img" aria-label="Gasto de mantenimiento por mes">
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
          {#if ANCHO >= 600 || i % 3 === 0}
            <text class="eje" x={x + barra / 2} y={ALTO - 6} text-anchor="middle">{NOMBRES[i]}</text>
          {/if}
        </g>
      {/each}
      {#if presupuesto}
        {#if iguales}
          <line class="referencia" x1={IZQUIERDA} x2={ANCHO} y1={y(presupuesto)} y2={y(presupuesto)} />
          <text class="ref-texto" x={IZQUIERDA + 4} y={y(presupuesto) - 6}>
            presupuesto mensual {milesCorto(presupuesto)}
          </text>
        {:else}
          {#each meses as m, i (m.mes)}
            {@const alturaMes = y(m.presupuesto)}
            <line
              class="referencia"
              x1={IZQUIERDA + franja * i}
              x2={IZQUIERDA + franja * (i + 1)}
              y1={alturaMes}
              y2={alturaMes}
            />
          {/each}
        {/if}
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
    display: block;
  }
  .leyenda .cero {
    opacity: 0.85;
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
    font-size: 12px;
    fill: var(--muted);
    font-variant-numeric: tabular-nums;
  }
</style>
