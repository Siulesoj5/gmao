<script lang="ts">
  import { escalaLog, jackknife, marcasLog, NOMBRE_CUADRANTE, rangoLog, type Cuadrante } from './jackknife.ts';
  import { recortar } from './grafica.ts';

  /**
   * Diagrama Jack-knife: averías (horizontal) frente a MTTR (vertical), ambos en escala logarítmica, con los límites
   * que separan las averías agudas, crónicas y las dos cosas. Se puede ver como tabla.
   */
  let {
    numero,
    parada,
    nombre = (c: string) => c,
    titulo,
  }: {
    numero: { clave: string; valor: number }[];
    parada: { clave: string; valor: number }[];
    nombre?: (clave: string) => string;
    titulo: string;
  } = $props();

  const ANCHO = 720;
  const ALTO = 380;
  const M = { arriba: 16, derecha: 24, abajo: 44, izquierda: 56 };
  const jk = $derived(jackknife(numero, parada));
  const rx = $derived(rangoLog(jk.puntos.map((p) => p.n)));
  const ry = $derived(rangoLog(jk.puntos.map((p) => p.mttr)));
  const x = $derived(escalaLog(rx[0], rx[1], M.izquierda, ANCHO - M.derecha));
  const y = $derived(escalaLog(ry[0], ry[1], ALTO - M.abajo, M.arriba));
  // Se rotulan los puntos con más parada (como mucho 6); el resto sale al pasar por encima y en la tabla.
  const rotulados = $derived(
    new Set(
      jk.puntos
        .toSorted((a, b) => b.parada - a.parada)
        .slice(0, 6)
        .map((p) => p.clave),
    ),
  );
  let tabla = $state(false);
  const fmt = (v: number, d = 1) => v.toLocaleString('es-ES', { maximumFractionDigits: d });
  const ORDEN: Cuadrante[] = ['agudo-cronico', 'agudo', 'cronico', 'controlado'];
</script>

<figure>
  <figcaption class="fila">
    <strong>{titulo}</strong>
    {#each ORDEN as c (c)}<span class="leyenda"><i class="punto-leyenda {c}"></i>{NOMBRE_CUADRANTE[c]}</span>{/each}
    <button class="btn sutil" type="button" onclick={() => (tabla = !tabla)}>
      {tabla ? 'Ver gráfica' : 'Ver como tabla'}
    </button>
  </figcaption>

  {#if jk.puntos.length === 0}
    <p class="muted">No hay averías en este periodo.</p>
  {:else if tabla}
    <table>
      <thead>
        <tr>
          <th>Categoría</th><th class="num">Averías</th><th class="num">Parada (h)</th><th class="num">MTTR (h)</th><th>
            Tipo
          </th>
        </tr>
      </thead>
      <tbody>
        {#each jk.puntos.toSorted((a, b) => b.parada - a.parada) as p (p.clave)}
          <tr>
            <td>{p.clave}</td><td class="num">{p.n}</td><td class="num">{fmt(p.parada)}</td><td class="num">
              {fmt(p.mttr, 2)}
            </td><td>{NOMBRE_CUADRANTE[p.cuadrante]}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {:else}
    <svg
      viewBox="0 0 {ANCHO} {ALTO}"
      role="img"
      aria-label="{titulo}. Límite de MTTR {fmt(jk.limiteMttr, 2)} h; límite de averías {fmt(jk.limiteN)}."
    >
      {#each marcasLog(rx[0], rx[1]) as v (v)}
        <line class="rejilla-linea" x1={x(v)} x2={x(v)} y1={M.arriba} y2={ALTO - M.abajo} />
        <text class="eje" x={x(v)} y={ALTO - M.abajo + 18} text-anchor="middle">{fmt(v)}</text>
      {/each}
      {#each marcasLog(ry[0], ry[1]) as v (v)}
        <line class="rejilla-linea" x1={M.izquierda} x2={ANCHO - M.derecha} y1={y(v)} y2={y(v)} />
        <text class="eje" x={M.izquierda - 8} y={y(v) + 4} text-anchor="end">{fmt(v, 2)}</text>
      {/each}
      <text class="eje titulo-eje" x={(M.izquierda + ANCHO - M.derecha) / 2} y={ALTO - 6} text-anchor="middle">
        Número de averías (escala logarítmica)
      </text>
      <text class="eje titulo-eje" transform="translate(14 {(ALTO - M.abajo) / 2}) rotate(-90)" text-anchor="middle">
        MTTR, h
      </text>

      <line class="limite" x1={x(jk.limiteN)} x2={x(jk.limiteN)} y1={M.arriba} y2={ALTO - M.abajo} />
      <line class="limite" x1={M.izquierda} x2={ANCHO - M.derecha} y1={y(jk.limiteMttr)} y2={y(jk.limiteMttr)} />
      <text class="zona-texto" x={ANCHO - M.derecha - 6} y={M.arriba + 14} text-anchor="end">Agudas y crónicas</text>
      <text class="zona-texto" x={M.izquierda + 6} y={M.arriba + 14}>Agudas</text>
      <text class="zona-texto" x={ANCHO - M.derecha - 6} y={ALTO - M.abajo - 8} text-anchor="end">Crónicas</text>

      {#each jk.puntos as p (p.clave)}
        <g class="p {p.cuadrante}">
          <title>
            {p.clave}: {p.n} averías, {fmt(p.parada)} h de parada, MTTR {fmt(p.mttr, 2)} h. {NOMBRE_CUADRANTE[
              p.cuadrante
            ]}.
          </title>
          <circle class="zona" cx={x(p.n)} cy={y(p.mttr)} r="12" />
          <circle cx={x(p.n)} cy={y(p.mttr)} r="5" />
          {#if rotulados.has(p.clave)}
            {@const izquierda = x(p.n) > ANCHO * 0.6}
            <text
              class="rotulo"
              x={x(p.n) + (izquierda ? -9 : 9)}
              y={y(p.mttr) - 7}
              text-anchor={izquierda ? 'end' : 'start'}
            >
              {recortar(nombre(p.clave), 210)}
            </text>
          {/if}
        </g>
      {/each}
    </svg>
    <p class="muted nota">
      Límites: MTTR medio {fmt(jk.limiteMttr, 2)} h (parada total / averías) y {fmt(jk.limiteN)} averías por categoría (averías
      / categorías). Método de Knights (2001).
    </p>
  {/if}
</figure>

<style>
  figure {
    margin: 0;
  }
  figcaption {
    margin-bottom: 8px;
    font-size: 13px;
  }
  figcaption strong {
    font-size: 15px;
  }
  .leyenda {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--muted);
  }
  .punto-leyenda {
    width: 10px;
    height: 10px;
    border-radius: 50%;
  }
  svg {
    width: 100%;
    height: auto;
    display: block;
  }
  .rejilla-linea {
    stroke: var(--border);
    stroke-width: 1;
  }
  .eje {
    font-size: 12px;
    fill: var(--muted);
  }
  .limite {
    stroke: var(--muted);
    stroke-width: 1.5;
    stroke-dasharray: 5 4;
  }
  .zona-texto {
    font-size: 12px;
    fill: var(--muted);
    font-style: italic;
  }
  .zona {
    fill: transparent;
  }
  .p circle:not(.zona) {
    stroke: var(--bg);
    stroke-width: 2;
  }
  .p:hover circle:not(.zona) {
    r: 7;
  }
  .rotulo {
    font-size: 12px;
    fill: var(--text);
    paint-order: stroke;
    stroke: var(--bg);
    stroke-width: 3px;
  }
  .agudo-cronico circle:not(.zona),
  .punto-leyenda.agudo-cronico {
    fill: var(--danger);
    background: var(--danger);
  }
  .agudo circle:not(.zona),
  .punto-leyenda.agudo {
    fill: var(--warn);
    background: var(--warn);
  }
  .cronico circle:not(.zona),
  .punto-leyenda.cronico {
    fill: var(--serie-2);
    background: var(--serie-2);
  }
  .controlado circle:not(.zona),
  .punto-leyenda.controlado {
    fill: var(--serie-1);
    background: var(--serie-1);
  }
  .nota {
    font-size: 12px;
    margin-top: 4px;
  }
</style>
