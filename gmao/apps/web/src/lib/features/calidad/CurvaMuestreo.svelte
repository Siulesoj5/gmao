<script lang="ts">
  import { numero } from '#lib/ui/formato.ts';
  import type { VersionControl } from './controles.ts';
  import { aceptar, calidadCon, curva, metodo } from './curva.ts';

  /** Lo que deja pasar un plan: cada cuánto se acepta lo que llega, según lo malo que venga. */
  let { muestreo: m }: { muestreo: VersionControl['muestreo'] } = $props();
  let cual = $state(0);
  let cantidad = $state<number | null>(null);
  const fila = $derived(m.filas[cual]!);
  const etapas = $derived([{ n: fila.n, ac: fila.ac, re: fila.re }, ...fila.mas]);
  const total = $derived(etapas.reduce((s, e) => s + e.n, 0));
  const hay = $derived(cantidad && cantidad > total ? Math.floor(cantidad) : null);
  const como = $derived(metodo(etapas, m.cuenta, hay));
  const puntos = $derived(curva(etapas, como, hay ?? 0));
  const bien = $derived(calidadCon(etapas, 0.95, como, hay ?? 0));
  const mal = $derived(calidadCon(etapas, 0.1, como, hay ?? 0));
  const fallos = $derived(m.cuenta === 'fallos');
  const cuanto = (p: number) =>
    fallos
      ? `${numero(Number((p * 100).toPrecision(2)))} fallos cada 100 piezas`
      : `un ${numero(Number((p * 100).toPrecision(2)))} % de malas`;

  const ANCHO = 760;
  const ALTO = 260;
  const M = { arriba: 16, abajo: 40, izq: 52, der: 24 };
  const fin = $derived(puntos.at(-1)!.p || 1);
  const px = (p: number) => M.izq + ((ANCHO - M.izq - M.der) * p) / fin;
  const py = (pa: number) => ALTO - M.abajo - (ALTO - M.arriba - M.abajo) * pa;
  const NOMBRES = { binomial: 'binomial', hipergeometrica: 'hipergeométrica', poisson: 'de Poisson' } as const;
</script>

<div class="datos">
  {#if m.filas.length > 1}
    <label>
      Para qué cantidad
      <select bind:value={cual}>
        {#each m.filas as f, i (i)}
          <option value={i}>{f.hasta === null ? 'Cuando hay más' : `Hasta ${numero(f.hasta)}`}</option>
        {/each}
      </select>
    </label>
  {/if}
  {#if !fallos}
    <label>
      Cuántas hay, si se sabe
      <input type="number" min={total + 1} max="100000" step="1" placeholder="Muchas" bind:value={cantidad} />
    </label>
  {/if}
</div>
<ul>
  <li>Si viene {cuanto(bien)}, se acepta casi siempre: 95 de cada 100 veces, o más.</li>
  <li>Si viene más de {cuanto(mal)}, se acepta pocas veces: menos de 10 de cada 100.</li>
</ul>
<figure>
  <figcaption>De cada 100 veces, cuántas se acepta</figcaption>
  <svg viewBox="0 0 {ANCHO} {ALTO}" role="img" aria-label="Curva de lo que se acepta según lo malo que venga">
    {#each [0, 25, 50, 75, 100] as v (v)}
      <line class="guia" x1={M.izq} x2={ANCHO - M.der} y1={py(v / 100)} y2={py(v / 100)} />
      <text class="eje" x={M.izq - 8} y={py(v / 100) + 4} text-anchor="end">{v}</text>
    {/each}
    {#each [0, 0.25, 0.5, 0.75, 1] as v (v)}
      <text class="eje" x={px(fin * v)} y={ALTO - 22} text-anchor="middle">
        {numero(Number((fin * v * 100).toPrecision(2)))}{fallos ? '' : ' %'}
      </text>
    {/each}
    <text class="eje" x={(ANCHO + M.izq - M.der) / 2} y={ALTO - 4} text-anchor="middle">
      {fallos ? 'Fallos cada 100 piezas' : 'Malas que vienen'}
    </text>
    <polyline points={puntos.map((x) => `${px(x.p)},${py(x.pa)}`).join(' ')} />
    {#each [bien, mal] as p, i (i)}
      {#if p <= fin}
        <circle cx={px(p)} cy={py(aceptar(etapas, p, como, hay ?? 0))} r="5">
          <title>
            {cuanto(p)}: se acepta {numero(Math.round(aceptar(etapas, p, como, hay ?? 0) * 100))} de cada 100
          </title>
        </circle>
      {/if}
    {/each}
  </svg>
</figure>
<p class="muted">
  Calculada con la distribución {NOMBRES[como]}. Es una cuenta: supone que las piezas se cogen al azar.
</p>

<style>
  .datos {
    display: flex;
    flex-wrap: wrap;
    gap: 10px 16px;
    margin: 10px 0;
  }
  label {
    display: grid;
    gap: 4px;
  }
  figure {
    max-width: 760px;
    margin: 10px 0;
    overflow-x: auto;
  }
  figcaption {
    margin-bottom: 4px;
    font-weight: 600;
  }
  svg {
    display: block;
    width: 100%;
    min-width: 420px;
    height: auto;
  }
  polyline {
    fill: none;
    stroke: var(--serie-1);
    stroke-width: 2;
  }
  circle {
    fill: var(--serie-1);
    stroke: var(--hoja);
    stroke-width: 2;
  }
  .guia {
    stroke: var(--border);
  }
  .eje {
    font-size: 12px;
    fill: var(--muted);
  }
</style>
