<script lang="ts">
  /**
   * Una línea pequeña con las últimas medidas de un punto y, en discontinuo, el umbral de alerta (naranja) y el de
   * alarma (rojo). La escala vertical abarca las medidas y los umbrales, para ver lo lejos o cerca que están.
   */
  let {
    valores,
    alerta = null,
    alarma,
    alarmaContraria = null,
    ancho = 150,
    alto = 34,
  }: {
    valores: readonly number[];
    alerta?: number | null;
    alarma: number;
    alarmaContraria?: number | null;
    ancho?: number;
    alto?: number;
  } = $props();

  const margen = 3;
  const escala = $derived.by(() => {
    const todos = [...valores, alarma, ...[alerta, alarmaContraria].filter((x) => x !== null)];
    const min = Math.min(...todos);
    const max = Math.max(...todos);
    const rango = max - min || 1;
    return (v: number) => margen + (alto - 2 * margen) * (1 - (v - min) / rango);
  });
  const linea = $derived(
    valores.length > 1
      ? valores.map((v, i) => `${((i / (valores.length - 1)) * ancho).toFixed(1)},${escala(v).toFixed(1)}`).join(' ')
      : '',
  );
</script>

<svg
  width={ancho}
  height={alto}
  viewBox="0 0 {ancho} {alto}"
  role="img"
  aria-label={valores.length ? `Últimas medidas: ${valores.join(', ')}` : 'Sin medidas'}
>
  <line class="alarma" x1="0" x2={ancho} y1={escala(alarma)} y2={escala(alarma)} />
  {#if alarmaContraria !== null}
    <line class="alarma" x1="0" x2={ancho} y1={escala(alarmaContraria)} y2={escala(alarmaContraria)} />
  {/if}
  {#if alerta !== null}<line class="alerta" x1="0" x2={ancho} y1={escala(alerta)} y2={escala(alerta)} />{/if}
  {#if linea}<polyline points={linea} />{/if}
</svg>

<style>
  svg {
    display: block;
    overflow: visible;
  }
  line {
    stroke-width: 1;
    stroke-dasharray: 3 3;
  }
  .alarma {
    stroke: var(--danger);
  }
  .alerta {
    stroke: var(--warn);
  }
  polyline {
    fill: none;
    stroke: var(--accent);
    stroke-width: 1.8;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
</style>
