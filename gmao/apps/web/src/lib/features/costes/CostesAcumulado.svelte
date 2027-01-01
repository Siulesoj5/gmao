<script lang="ts">
  import { acumular, milesCorto, pasoRedondo, separarEtiquetas } from '#lib/features/costes/resumen.ts';
  import { eurosRedondos as euros } from '#lib/ui/formato.ts';

  /**
   * Gasto acumulado del año, mes a mes, frente al del año anterior (en gris) y, si lo hay, frente al presupuesto
   * repartido por meses (discontinuo rojo). En el año en curso, una línea discontinua lleva lo gastado hasta
   * la previsión al cierre. La gráfica se dibuja al ancho real de su sitio, así la letra no crece con la pantalla.
   */
  let {
    anio,
    meses,
    anteriores = null,
    presupuesto = null,
    porMes = null,
    prevision = null,
    mesActual = 12,
  }: {
    anio: number;
    /** El gasto de cada mes de este año (12 cifras). */
    meses: readonly number[];
    /** El de cada mes del año anterior, o null si aún no se sabe. */
    anteriores?: readonly number[] | null;
    presupuesto?: number | null;
    /** Lo que toca cada mes, si no es a partes iguales. */
    porMes?: readonly number[] | null;
    prevision?: number | null;
    /** Hasta qué mes (1 a 12) hay datos; 13 si el año ya acabó. */
    mesActual?: number;
  } = $props();

  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const ALTO = 240;
  const ABAJO = 26;
  const ARRIBA = 12;
  const IZQUIERDA = 48;
  let ancho = $state(0);
  // En el móvil no caben los nombres al final de cada línea (basta la leyenda) ni todos los meses: uno de cada tres.
  const estrecha = $derived(ancho < 600);
  const DERECHA = $derived(estrecha ? 10 : 150);
  const hasta = $derived(Math.min(12, mesActual));
  const este = $derived(acumular(meses).slice(0, hasta));
  const antes = $derived(anteriores ? acumular(anteriores) : null);
  const toca = $derived(
    presupuesto ? (porMes ? acumular(porMes) : meses.map((_, i) => (presupuesto * (i + 1)) / 12)) : null,
  );
  const maximo = $derived(
    Math.max(este.at(-1) ?? 0, antes?.at(-1) ?? 0, presupuesto ?? 0, mesActual <= 12 ? (prevision ?? 0) : 0),
  );
  const paso = $derived(pasoRedondo(maximo, 4));
  const franja = $derived((ancho - IZQUIERDA - DERECHA) / 12);
  // Cada mes se pinta al final de su franja: el acumulado es lo que se lleva gastado al acabar el mes.
  const x = (i: number) => IZQUIERDA + franja * (i + 1);
  const y = (v: number) => ALTO - ABAJO - ((ALTO - ABAJO - ARRIBA) * v) / (paso * 4);
  const trazo = (serie: readonly number[]) =>
    [`${IZQUIERDA},${y(0)}`, ...serie.map((v, i) => `${x(i)},${y(v)}`)].join(' ');

  type Final = { clase: string; texto: string; valor: number };
  const finales = $derived.by(() => {
    const f: Final[] = [];
    const ultimo = este.at(-1);
    if (ultimo !== undefined) f.push({ clase: 'este', texto: `${anio} · ${euros(ultimo)}`, valor: ultimo });
    if (prevision !== null && mesActual <= 12 && hasta < 12)
      f.push({ clase: 'prevision', texto: `previsión · ${euros(prevision)}`, valor: prevision });
    const ultimoAntes = antes?.at(-1);
    if (ultimoAntes !== undefined)
      f.push({ clase: 'antes', texto: `${anio - 1} · ${euros(ultimoAntes)}`, valor: ultimoAntes });
    if (presupuesto) f.push({ clase: 'ref', texto: `presupuesto · ${euros(presupuesto)}`, valor: presupuesto });
    return f;
  });
  // El año en curso acaba donde llegan sus datos; los demás finales, en diciembre.
  const xFinal = (f: Final) => (f.clase === 'este' ? x(este.length - 1) : x(11));
  const alturas = $derived(
    separarEtiquetas(
      finales.map((f) => y(f.valor) + 4),
      16,
    ),
  );
</script>

<figure bind:clientWidth={ancho}>
  <figcaption class="cabeza">
    <span class="titulo">Gasto acumulado en el año</span>
    <span class="leyenda">
      <span><i class="este"></i>{anio}</span>
      {#if antes}<span><i class="antes"></i>{anio - 1}</span>{/if}
      {#if presupuesto}<span><i class="ref"></i>Presupuesto</span>{/if}
      {#if prevision !== null && mesActual <= 12 && hasta < 12}<span><i class="prevision"></i>Previsión</span>{/if}
    </span>
  </figcaption>
  {#if ancho > 0}
    <svg width={ancho} height={ALTO} role="img" aria-label="Gasto acumulado en {anio}">
      {#each [0, 1, 2, 3, 4] as k (k)}
        <line class="rejilla" x1={IZQUIERDA} x2={x(11)} y1={y(k * paso)} y2={y(k * paso)} />
        <text class="eje" x={IZQUIERDA - 8} y={y(k * paso) + 4} text-anchor="end">{milesCorto(k * paso)}</text>
      {/each}
      {#each MESES as m, i (m)}
        {#if !estrecha || i % 3 === 0}
          <text class="eje" x={x(i)} y={ALTO - 6} text-anchor="middle">{m}</text>
        {/if}
      {/each}
      {#if toca}<polyline class="ref" points={trazo(toca)} />{/if}
      {#if antes}<polyline class="antes" points={trazo(antes)} />{/if}
      {#if prevision !== null && mesActual <= 12 && hasta < 12 && este.length}
        <line class="prevision" x1={x(este.length - 1)} y1={y(este.at(-1)!)} x2={x(11)} y2={y(prevision)} />
      {/if}
      {#if este.length}
        <polyline class="este" points={trazo(este)} />
        <circle class="este" cx={x(este.length - 1)} cy={y(este.at(-1)!)} r="4" />
      {/if}
      {#if !estrecha}
        {#each finales as f, i (f.clase)}
          <text class="final {f.clase}" x={xFinal(f) + 10} y={alturas[i]}>{f.texto}</text>
        {/each}
      {/if}
      <!-- Pasando por encima de un mes sale lo que se llevaba gastado. -->
      {#each MESES as m, i (m)}
        <rect class="zona" x={x(i) - franja / 2} y="0" width={franja} height={ALTO - ABAJO}>
          <title>
            {m}: {este[i] !== undefined ? `${anio} · ${euros(este[i])}` : `${anio} · aún no`}{antes
              ? ` · ${anio - 1} · ${euros(antes[i] ?? 0)}`
              : ''}{toca ? ` · presupuesto hasta aquí ${euros(toca[i]!)}` : ''}
          </title>
        </rect>
      {/each}
    </svg>
  {/if}
</figure>

<style>
  figure {
    margin: 0;
    min-width: 0;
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
    width: 14px;
    height: 0;
    border-top: 2px solid;
    display: inline-block;
  }
  i.este {
    border-color: var(--accent);
  }
  i.antes {
    border-color: var(--linea);
  }
  i.ref {
    border-top: 2px dashed var(--danger);
  }
  i.prevision {
    border-top: 2px dashed var(--accent);
  }
  svg {
    display: block;
    overflow: visible;
  }
  .rejilla {
    stroke: var(--border);
  }
  .eje {
    font-size: 12px;
    fill: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  polyline {
    fill: none;
    stroke-width: 2;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  polyline.este {
    stroke: var(--accent);
    stroke-width: 2.5;
  }
  polyline.antes {
    stroke: var(--linea);
  }
  polyline.ref {
    fill: none;
    stroke: var(--danger);
    stroke-width: 1.5;
    stroke-dasharray: 5 4;
  }
  line.prevision {
    stroke: var(--accent);
    stroke-width: 2;
    stroke-dasharray: 4 4;
  }
  circle.este {
    fill: var(--accent);
    stroke: var(--hoja);
    stroke-width: 2;
  }
  .final {
    font-size: 12.5px;
    fill: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .final.este {
    fill: var(--text);
    font-weight: 600;
  }
  .final.ref {
    fill: var(--danger);
  }
  .zona {
    fill: transparent;
  }
  .zona:hover {
    fill: var(--hover);
    opacity: 0.5;
  }
</style>
