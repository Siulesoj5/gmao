<script lang="ts">
  import type { Cambio } from '../inicio/resumen.ts';

  /**
   * Un número destacado (MTBF, MTTR…) con su unidad y una línea que explica qué es. Si se le da `cambio`, dice cómo ha
   * ido frente al periodo anterior (flecha y texto, no solo color); con `medidor`, una barra de 0 a 100 %.
   */
  let {
    nombre,
    valor,
    unidad,
    ayuda,
    cambio = null,
    medidor = false,
  }: {
    nombre: string;
    valor: number | null;
    unidad: string;
    ayuda: string;
    cambio?: Cambio | null;
    medidor?: boolean;
  } = $props();
</script>

<div class="indicador">
  <div class="nombre">{nombre}</div>
  <div class="valor">
    {#if valor === null}<span class="sin">Sin datos</span>{:else}{valor.toLocaleString('es-ES', {
        maximumFractionDigits: 2,
      })}<small>
        {unidad}
      </small>{/if}
  </div>
  {#if medidor && valor !== null}
    <div class="medidor" role="meter" aria-label={nombre} aria-valuenow={valor} aria-valuemin={0} aria-valuemax={100}>
      <span style:width="{Math.min(Math.max(valor, 0), 100)}%"></span>
    </div>
  {/if}
  {#if cambio}<div class="cambio {cambio.tono}">{cambio.texto}</div>{/if}
  <div class="ayuda">{ayuda}</div>
</div>

<style>
  .indicador {
    display: grid;
    gap: 4px;
    align-content: start;
    padding-top: 10px;
    border-top: 1px solid var(--linea);
  }
  .nombre {
    font-size: 13px;
    color: var(--muted);
    font-weight: 600;
  }
  .valor {
    font-size: 30px;
    font-weight: 650;
    letter-spacing: -0.02em;
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
  }
  /* Sin dato: un texto discreto a la altura del número, en vez de una raya grande. */
  .sin {
    display: inline-block;
    font-size: 15px;
    font-weight: 500;
    letter-spacing: 0;
    color: var(--muted);
    padding: 8px 0 5px;
  }
  small {
    font-size: 14px;
    color: var(--muted);
    font-weight: 400;
  }
  .medidor {
    height: 6px;
    border-radius: 3px;
    background: var(--hover);
    overflow: hidden;
  }
  .medidor span {
    display: block;
    height: 100%;
    background: var(--serie-1);
    border-radius: 3px;
  }
  .cambio {
    font-size: 13px;
    font-weight: 600;
  }
  .cambio.mejor {
    color: var(--ok);
  }
  .cambio.peor {
    color: var(--danger);
  }
  .cambio.igual {
    color: var(--muted);
  }
  .ayuda {
    font-size: 12px;
    color: var(--muted);
  }
</style>
