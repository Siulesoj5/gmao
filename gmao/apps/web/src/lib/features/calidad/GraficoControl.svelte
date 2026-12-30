<script lang="ts">
  import { marcasLineales } from '#lib/features/indicadores/serie.ts';
  import { type Carta, cifra, SENALES } from './estudios.ts';

  /** Un gráfico de control: los puntos por orden, el centro y los límites. Al pulsar un punto se elige. */
  let {
    carta,
    titulo,
    elegido = null,
    alElegir,
  }: { carta: Carta; titulo: string; elegido?: number | null; alElegir?: (numero: number) => void } = $props();

  const ANCHO = 760;
  const ALTO = 230;
  const M = { arriba: 14, derecha: 118, abajo: 26, izquierda: 58 };
  const ps = $derived(carta.puntos);
  const valores = $derived(ps.flatMap((p) => [p.valor, p.lic, p.lsc]));
  const marcas = $derived(marcasLineales(Math.min(...valores), Math.max(...valores), 4));
  const lo = $derived(Math.min(...valores));
  const hi = $derived(Math.max(...valores));
  const px = (i: number) =>
    M.izquierda + ((ANCHO - M.izquierda - M.derecha) * (ps.length === 1 ? 0.5 : i)) / Math.max(1, ps.length - 1);
  const py = (v: number) => M.arriba + (ALTO - M.arriba - M.abajo) * (1 - (v - lo) / (hi - lo || 1));
  const linea = $derived(ps.flatMap((p, i) => (p.apartado ? [] : [`${px(i)},${py(p.valor)}`])).join(' '));
  /** Los límites cambian de un punto a otro cuando no se mira siempre lo mismo: van a escalones. */
  const escalones = (cual: 'lic' | 'lsc') =>
    ps
      .map((p, i) => {
        const medio = (px(1) - px(0)) / 2 || 20;
        return `${i ? 'L' : 'M'}${Math.max(M.izquierda, px(i) - medio)},${py(p[cual])}L${Math.min(ANCHO - M.derecha, px(i) + medio)},${py(p[cual])}`;
      })
      .join('');
  const cada = $derived(Math.max(1, Math.ceil(ps.length / 12)));
  const ultimo = $derived(ps.at(-1));
  const conSenal = $derived(ps.filter((p) => p.senales.length).length);
  /** Las tres etiquetas de la derecha, separadas para que no se pisen. */
  const etiquetas = $derived.by(() => {
    if (!ultimo) return [];
    const e = [
      { texto: `Límite ${cifra(ultimo.lsc)}`, y: py(ultimo.lsc) + 4 },
      { texto: `Centro ${cifra(carta.centro)}`, y: py(carta.centro) + 4 },
      { texto: `Límite ${cifra(ultimo.lic)}`, y: py(ultimo.lic) + 4 },
    ];
    for (let i = 1; i < 3; i++) e[i]!.y = Math.max(e[i]!.y, e[i - 1]!.y + 14);
    return e;
  });
</script>

<figure>
  <figcaption>{titulo}</figcaption>
  <svg
    viewBox="0 0 {ANCHO} {ALTO}"
    role="group"
    aria-label="{titulo}: {ps.length} puntos, {conSenal ? `${conSenal} con una señal` : 'ninguno con señales'}"
  >
    {#each marcas as v (v)}
      <line class="rejilla" x1={M.izquierda} x2={ANCHO - M.derecha} y1={py(v)} y2={py(v)} />
      <text class="eje" x={M.izquierda - 6} y={py(v) + 4} text-anchor="end">{cifra(v)}</text>
    {/each}
    <line class="centro" x1={M.izquierda} x2={ANCHO - M.derecha} y1={py(carta.centro)} y2={py(carta.centro)} />
    <path class="limite" d={escalones('lsc')} />
    <path class="limite" d={escalones('lic')} />
    {#each etiquetas as e, i (i)}<text class="etiqueta" x={ANCHO - M.derecha + 6} y={e.y}>{e.texto}</text>{/each}
    <polyline points={linea} />
    {#each ps as p, i (p.numero)}
      {#if i % cada === 0}
        <text class="eje" x={px(i)} y={ALTO - 8} text-anchor="middle">{p.numero}</text>
      {/if}
      {@const que = `Punto ${p.numero}: ${cifra(p.valor)}${p.apartado ? ', apartado' : ''}${p.senales.map((s) => `. ${SENALES[s]}`).join('')}`}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <g
        class="punto"
        class:senal={p.senales.length > 0}
        class:apartado={p.apartado}
        class:elegido={elegido === p.numero}
        role={alElegir ? 'button' : 'img'}
        tabindex={alElegir ? 0 : undefined}
        aria-label={que}
        onclick={() => alElegir?.(p.numero)}
        onkeydown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          alElegir?.(p.numero);
        }}
      >
        <title>{que}</title>
        <circle class="zona" cx={px(i)} cy={py(p.valor)} r="11" />
        {#if p.senales.length}
          <path
            d="M{px(i)},{py(p.valor) - 7}L{px(i) + 7},{py(p.valor)}L{px(i)},{py(p.valor) + 7}L{px(i) - 7},{py(
              p.valor,
            )}Z"
          />
        {:else}<circle cx={px(i)} cy={py(p.valor)} r="4" />{/if}
      </g>
    {/each}
  </svg>
</figure>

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
    min-width: 560px;
    height: auto;
  }
  .rejilla {
    stroke: var(--border);
  }
  .centro {
    stroke: var(--muted);
    stroke-width: 1.5;
  }
  .limite {
    fill: none;
    stroke: var(--danger);
    stroke-width: 1.5;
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
    stroke-width: 1.5;
  }
  .punto path {
    fill: var(--danger);
    stroke: var(--bg);
    stroke-width: 1.5;
  }
  .punto.apartado circle {
    fill: var(--bg);
    stroke: var(--muted);
  }
  .punto[role='button'] {
    cursor: pointer;
  }
  .punto circle.zona {
    fill: transparent;
    stroke: none;
  }
  .punto.elegido circle.zona,
  .punto:focus-visible circle.zona {
    stroke: var(--text);
    stroke-width: 2;
  }
  .punto:focus-visible {
    outline: none;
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
