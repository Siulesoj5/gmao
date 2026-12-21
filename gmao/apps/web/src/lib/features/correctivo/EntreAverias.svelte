<script lang="ts">
  import { fecha, numero } from '#lib/ui/formato.ts';
  import { acumulado, ALTO, ANCHO, columnasTbf, deUnaMaquina, MARGEN, type AveriaUso } from './entre-averias.ts';

  /**
   * Horas de uso entre las averías de una máquina y averías acumuladas. Siguen los filtros de la lista; los mismos
   * datos están en la tabla de debajo. Pasando por encima de cada avería sale su detalle.
   */
  let {
    filas,
    mtbf,
    porElemento = false,
  }: {
    filas: readonly AveriaUso[];
    mtbf: number | null;
    /** La lista es de un solo elemento: las horas se cuentan desde la avería anterior de ese elemento. */
    porElemento?: boolean;
  } = $props();

  const una = $derived(deUnaMaquina(filas));
  const tbf = $derived(una ? columnasTbf(filas, mtbf) : null);
  const curva = $derived(una ? acumulado(filas) : null);
  const base = ALTO - MARGEN.abajo;
  const derecha = ANCHO - MARGEN.derecha;
  const detalle = (a: AveriaUso) => `OT ${a.id} · ${fecha(a.creada)} · ${a.titulo}`;
</script>

{#if filas.length && !una}
  <p class="muted">Elige una máquina para ver sus horas de uso entre averías y si falla cada vez más.</p>
{:else if tbf || curva}
  <div class="graficos">
    {#if tbf}
      <figure>
        <figcaption>
          Horas de uso {porElemento ? 'entre averías del elemento' : 'hasta cada avería'}
        </figcaption>
        <svg
          viewBox="0 0 {ANCHO} {ALTO}"
          role="img"
          aria-label="Horas de uso desde la avería anterior: {tbf.columnas.length} averías, media {numero(mtbf, 1)} h"
        >
          {#each tbf.marcas as m (m.valor)}
            <line class={m.valor ? 'guia' : 'base'} x1={MARGEN.izquierda} x2={derecha} y1={m.y} y2={m.y} />
            <text class="eje" x={MARGEN.izquierda - 8} y={m.y + 4} text-anchor="end">{numero(m.valor)}</text>
          {/each}
          {#each tbf.columnas as c (c.averia.id)}
            <g class="dato">
              <title>{detalle(c.averia)}: {numero(c.averia.tbf_horas, 1)} h</title>
              <rect class="zona" x={c.x} y="0" width={c.franja} height={base} />
              <path class="columna" d={c.path} />
              {#if c.rotulo}<text class="eje" x={c.cx} y={base + 18} text-anchor="middle">{c.rotulo}</text>{/if}
            </g>
          {/each}
          {#if tbf.media !== null}
            <line class="referencia" x1={MARGEN.izquierda} x2={derecha} y1={tbf.media} y2={tbf.media} />
            <text class="rotulo" x={derecha + 6} y={tbf.media - 2}>MTBF</text>
            <text class="rotulo" x={derecha + 6} y={tbf.media + 13}>{numero(mtbf, 1)} h</text>
          {/if}
        </svg>
      </figure>
    {/if}
    {#if curva}
      {@const ultimo = curva.puntos.at(-1)!}
      <figure>
        <figcaption>
          Averías acumuladas
          <span class="leyenda">
            <svg width="22" height="8" aria-hidden="true"><line class="referencia" x1="0" x2="22" y1="4" y2="4" /></svg>
            Si fallara siempre al mismo ritmo
          </span>
        </figcaption>
        <svg
          viewBox="0 0 {ANCHO} {ALTO}"
          role="img"
          aria-label="Averías acumuladas según las horas de uso de la máquina: {ultimo.n}"
        >
          {#each curva.marcasY as m (m.valor)}
            <line class={m.valor ? 'guia' : 'base'} x1={MARGEN.izquierda} x2={derecha} y1={m.y} y2={m.y} />
            <text class="eje" x={MARGEN.izquierda - 8} y={m.y + 4} text-anchor="end">{numero(m.valor)}</text>
          {/each}
          {#each curva.marcasX as m (m.valor)}
            <text class="eje" x={m.x} y={base + 18} text-anchor="middle">{numero(m.valor)}</text>
          {/each}
          <text class="eje" x={(MARGEN.izquierda + derecha) / 2} y={ALTO - 6} text-anchor="middle">
            Horas de uso de la máquina
          </text>
          <line class="referencia" {...curva.recta} />
          <path class="curva" d={curva.path} />
          {#each curva.puntos as p (p.averia.id)}
            <g class="dato">
              <title>{detalle(p.averia)}: avería {p.n}, a las {numero(p.averia.horas_uso_fallo, 1)} h</title>
              <circle class="toque" cx={p.x} cy={p.y} r="12" />
              <circle class="punto" class:final={p === ultimo} cx={p.x} cy={p.y} r="4.5" />
            </g>
          {/each}
          <text class="rotulo" x={ultimo.x + 10} y={ultimo.y + 4}>{ultimo.n}</text>
        </svg>
        <p class="muted lectura">Si la línea se empina al final, falla cada vez más a menudo.</p>
      </figure>
    {/if}
  </div>
{:else if filas.length}
  <p class="muted">Hacen falta al menos dos averías con las horas de uso apuntadas para ver el tiempo entre ellas.</p>
{/if}

<style>
  .graficos {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 28px 48px;
    margin-bottom: 24px;
  }
  @media (max-width: 900px) {
    .graficos {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  figure {
    margin: 0;
  }
  figcaption {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 20px;
    font-weight: 600;
    margin-bottom: 8px;
  }
  .leyenda {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    font-weight: 400;
    color: var(--muted);
  }
  figure > svg {
    width: 100%;
    height: auto;
    display: block;
  }
  .lectura {
    margin: 4px 0 0;
    font-size: 13px;
  }
  .guia {
    stroke: var(--border);
  }
  .base {
    stroke: var(--linea);
  }
  .referencia {
    stroke: var(--muted);
    stroke-width: 1.5;
    stroke-dasharray: 6 4;
  }
  .columna,
  .punto {
    fill: var(--serie-1);
  }
  .curva {
    fill: none;
    stroke: var(--serie-1);
    stroke-width: 2;
    stroke-linejoin: round;
  }
  .punto {
    stroke: var(--bg);
    stroke-width: 2;
    opacity: 0;
  }
  .punto.final,
  .dato:hover .punto {
    opacity: 1;
  }
  .zona,
  .toque {
    fill: transparent;
  }
  .dato:hover .zona {
    fill: var(--hover);
  }
  .eje,
  .rotulo {
    font-size: 12px;
    fill: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .rotulo {
    fill: var(--text);
  }
</style>
