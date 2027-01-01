<script lang="ts">
  import { marcasLineales } from '#lib/features/indicadores/serie.ts';
  import { fecha } from '#lib/ui/formato.ts';

  /**
   * Medidas de un punto en el tiempo, con los umbrales de alerta y alarma y la recta de tendencia (y = a + b·x, x en
   * días desde el origen) prolongada hasta la fecha en que llegaría a la alarma. El eje horizontal es el tiempo real,
   * así que las medidas espaciadas de forma irregular se ven como son.
   */
  let {
    lecturas,
    unidad,
    valorAlerta,
    valorAlarma,
    alertaContraria = null,
    alarmaContraria = null,
    tendencia,
    fechaAlarma,
  }: {
    lecturas: { id: number; fecha: string; valor: number }[];
    unidad: string;
    valorAlerta: number | null;
    valorAlarma: number;
    alertaContraria?: number | null;
    alarmaContraria?: number | null;
    tendencia: { origen: string; a: number; b: number; desde: string } | null;
    fechaAlarma: string | null;
  } = $props();

  const ANCHO = 640;
  const ALTO = 240;
  const M = { arriba: 16, derecha: 96, abajo: 28, izquierda: 48 };
  const DIA = 86_400_000;
  const t = (s: string) => Date.parse(`${s.slice(0, 10)}T00:00:00Z`);

  const orden = $derived([...lecturas].sort((x, y) => t(x.fecha) - t(y.fecha)));
  const finTendencia = $derived.by(() => {
    if (!tendencia || !orden.length) return null;
    const ultima = t(orden.at(-1)!.fecha);
    return fechaAlarma ? Math.max(ultima, t(fechaAlarma)) : ultima;
  });
  const enTendencia = (ms: number) => tendencia!.a + (tendencia!.b * (ms - t(tendencia!.origen))) / DIA;
  const x0 = $derived(orden.length ? t(orden[0]!.fecha) : 0);
  const x1 = $derived(Math.max(orden.length ? t(orden.at(-1)!.fecha) : 0, finTendencia ?? 0, x0 + DIA));
  const valores = $derived([
    ...orden.map((l) => l.valor),
    valorAlarma,
    ...[valorAlerta, alertaContraria, alarmaContraria].filter((x) => x !== null),
    ...(tendencia && finTendencia !== null ? [enTendencia(t(tendencia.desde)), enTendencia(finTendencia)] : []),
  ]);
  const marcas = $derived(marcasLineales(Math.min(...valores), Math.max(...valores), 4));
  const lo = $derived(Math.min(marcas[0] ?? 0, ...valores));
  const hi = $derived(Math.max(marcas.at(-1) ?? 1, ...valores));
  const px = (ms: number) => M.izquierda + ((ANCHO - M.izquierda - M.derecha) * (ms - x0)) / (x1 - x0 || 1);
  const py = (v: number) => M.arriba + (ALTO - M.arriba - M.abajo) * (1 - (v - lo) / (hi - lo || 1));
  const fmt = (v: number) => v.toLocaleString('es-ES', { maximumFractionDigits: 2 });
  const linea = $derived(orden.map((l) => `${px(t(l.fecha))},${py(l.valor)}`).join(' '));
  /** Unas pocas fechas en el eje: la primera, la última y dos intermedias. */
  const fechasEje = $derived([0, 1 / 3, 2 / 3, 1].map((f) => x0 + (x1 - x0) * f));
  const umbrales = $derived(
    [
      { clase: 'alarma', nombre: 'Alarma', valor: valorAlarma },
      { clase: 'alerta', nombre: 'Alerta', valor: valorAlerta },
      { clase: 'alarma', nombre: 'Alarma', valor: alarmaContraria },
      { clase: 'alerta', nombre: 'Alerta', valor: alertaContraria },
    ].flatMap((u) => (u.valor === null ? [] : [{ ...u, valor: u.valor, y: py(u.valor) }])),
  );
  /** Si dos etiquetas de umbral se pisan, la de más abajo baja lo justo. */
  const yEtiquetas = $derived.by(() => {
    const ys = umbrales.map((u) => u.y + 4);
    let antes = -Infinity;
    for (const i of [...ys.keys()].sort((a, b) => ys[a]! - ys[b]!)) ys[i] = antes = Math.max(ys[i]!, antes + 14);
    return ys;
  });
</script>

<figure>
  {#if orden.length === 0}
    <p class="muted">Todavía no hay medidas.</p>
  {:else}
    <ul class="leyenda" aria-hidden="true">
      <li><span class="muestra medida"></span>Medidas ({unidad})</li>
      {#if tendencia}<li><span class="muestra tendencia"></span>Tendencia</li>{/if}
    </ul>
    <svg
      viewBox="0 0 {ANCHO} {ALTO}"
      role="img"
      aria-label="Evolución de las medidas en {unidad}, con los umbrales de alerta y alarma"
    >
      {#each marcas as v (v)}
        <line class="rejilla-linea" x1={M.izquierda} x2={ANCHO - M.derecha} y1={py(v)} y2={py(v)} />
        <text class="eje" x={M.izquierda - 6} y={py(v) + 4} text-anchor="end">{fmt(v)}</text>
      {/each}
      {#each fechasEje as ms, i (i)}
        <text class="eje" x={px(ms)} y={ALTO - 8} text-anchor={i === 0 ? 'start' : i === 3 ? 'end' : 'middle'}>
          {fecha(new Date(ms).toISOString())}
        </text>
      {/each}
      {#each umbrales as u, i (i)}
        <line class="umbral {u.clase}" x1={M.izquierda} x2={ANCHO - M.derecha} y1={u.y} y2={u.y} />
        <text class="etiqueta" x={ANCHO - M.derecha + 6} y={yEtiquetas[i]}>{u.nombre} {fmt(u.valor)}</text>
      {/each}
      {#if tendencia && finTendencia !== null}
        {@const desde = t(tendencia.desde)}
        <line
          class="tendencia"
          x1={px(desde)}
          y1={py(enTendencia(desde))}
          x2={px(finTendencia)}
          y2={py(enTendencia(finTendencia))}
        />
      {/if}
      <polyline points={linea} />
      {#each orden as l (l.id)}
        <g class="punto">
          <title>{fecha(l.fecha)}: {fmt(l.valor)} {unidad}</title>
          <circle class="zona" cx={px(t(l.fecha))} cy={py(l.valor)} r="12" />
          <circle cx={px(t(l.fecha))} cy={py(l.valor)} r="4" />
        </g>
      {/each}
    </svg>
  {/if}
</figure>

<style>
  figure {
    margin: 0 0 8px;
  }
  svg {
    width: 100%;
    height: auto;
    display: block;
  }
  .leyenda {
    display: flex;
    gap: 16px;
    list-style: none;
    padding: 0;
    margin: 0 0 6px;
    font-size: 13px;
    color: var(--muted);
  }
  .leyenda li {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .muestra {
    display: inline-block;
    width: 16px;
    height: 0;
    border-top: 2px solid var(--serie-1);
  }
  .muestra.tendencia {
    border-top: 2px dashed var(--serie-2);
  }
  .rejilla-linea {
    stroke: var(--border);
    stroke-width: 1;
  }
  .umbral {
    stroke-width: 1.5;
  }
  .umbral.alarma {
    stroke: var(--danger);
  }
  .umbral.alerta {
    stroke: var(--warn);
    stroke-dasharray: 6 4;
  }
  .tendencia {
    stroke: var(--serie-2);
    stroke-width: 2;
    stroke-dasharray: 6 4;
  }
  polyline {
    fill: none;
    stroke: var(--serie-1);
    stroke-width: 2;
    stroke-linejoin: round;
  }
  .punto circle {
    fill: var(--serie-1);
    stroke: var(--bg);
    stroke-width: 2;
  }
  .punto circle.zona {
    fill: transparent;
    stroke: none;
  }
  .punto:hover circle:not(.zona) {
    r: 6;
  }
  .eje {
    font-size: 12px;
    fill: var(--muted);
  }
  .etiqueta {
    font-size: 12px;
    fill: var(--text);
  }
</style>
