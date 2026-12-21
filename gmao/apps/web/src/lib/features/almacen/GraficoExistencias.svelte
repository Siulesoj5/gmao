<script lang="ts">
  /**
   * Las existencias de un repuesto día a día (en escalón: cambian de golpe con cada movimiento) y, en discontinuo rojo,
   * el punto de pedido. Debajo, el principio de cada mes.
   */
  let {
    puntos,
    puntoPedido,
    unidad,
  }: { puntos: readonly { dia: string; cantidad: number }[]; puntoPedido: number; unidad: string } = $props();

  const ANCHO = 1000;
  const ALTO = 150;
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  const tope = $derived(Math.max(puntoPedido * 1.5, ...puntos.map((p) => p.cantidad), 1));
  const y = (v: number) => 8 + (ALTO - 16) * (1 - Math.max(0, v) / tope);
  const x = (i: number) => (puntos.length > 1 ? (i / (puntos.length - 1)) * ANCHO : 0);
  const camino = $derived(
    puntos
      .map((p, i) => (i === 0 ? `M0,${y(p.cantidad)}` : `H${x(i).toFixed(1)}V${y(p.cantidad).toFixed(1)}`))
      .join(''),
  );
  const meses = $derived(
    puntos.flatMap((p, i) =>
      p.dia.endsWith('-01') ? [{ izquierda: (x(i) / ANCHO) * 100, nombre: MESES[Number(p.dia.slice(5, 7)) - 1] }] : [],
    ),
  );
  const ultima = $derived(puntos.at(-1));
</script>

<figure class="grafico">
  <svg
    viewBox="0 0 {ANCHO} {ALTO}"
    preserveAspectRatio="none"
    role="img"
    aria-label="Existencias de los últimos {puntos.length} días: hoy {ultima?.cantidad ??
      0} {unidad}, punto de pedido {puntoPedido}"
  >
    {#if puntoPedido > 0}<line class="pedido" x1="0" x2={ANCHO} y1={y(puntoPedido)} y2={y(puntoPedido)} />{/if}
    <path d={camino} />
  </svg>
  {#if puntoPedido > 0}
    <span class="etiqueta-pedido" style:top="{14 + y(puntoPedido)}px">punto de pedido</span>
  {/if}
  <div class="meses" aria-hidden="true">
    {#each meses as m (m.izquierda)}<span style:left="{m.izquierda}%">{m.nombre}</span>{/each}
  </div>
</figure>

<style>
  .grafico {
    position: relative;
    margin: 0 0 8px;
    padding: 14px 18px 30px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--hoja);
  }
  svg {
    display: block;
    width: 100%;
    height: 150px;
    overflow: visible;
  }
  path {
    fill: none;
    stroke: var(--accent);
    stroke-width: 2;
    vector-effect: non-scaling-stroke;
    stroke-linejoin: round;
  }
  .pedido {
    stroke: var(--danger);
    stroke-width: 1.2;
    stroke-dasharray: 4 4;
    vector-effect: non-scaling-stroke;
  }
  .etiqueta-pedido {
    position: absolute;
    right: 20px;
    margin-top: -4px;
    transform: translateY(-100%);
    font-size: 11.5px;
    color: var(--danger);
    background: var(--hoja);
    padding: 0 4px;
  }
  .meses {
    position: absolute;
    left: 18px;
    right: 18px;
    bottom: 8px;
    height: 16px;
  }
  .meses span {
    position: absolute;
    transform: translateX(-50%);
    font-size: 11.5px;
    color: var(--muted);
  }
</style>
