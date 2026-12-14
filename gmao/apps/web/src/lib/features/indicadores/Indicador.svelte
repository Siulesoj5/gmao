<script lang="ts">
  /** Un número destacado (MTBF, MTTR…) con su unidad y una línea que explica qué es. */
  let { nombre, valor, unidad, ayuda }: { nombre: string; valor: number | null; unidad: string; ayuda: string } =
    $props();
</script>

<div class="panel indicador">
  <div class="nombre">{nombre}</div>
  <div class="valor">
    {#if valor === null}—{:else}{valor.toLocaleString('es-ES', { maximumFractionDigits: 2 })}<small>
        {unidad}
      </small>{/if}
  </div>
  <div class="ayuda">{ayuda}</div>
</div>

<style>
  .indicador {
    display: grid;
    gap: 4px;
  }
  .nombre {
    font-size: 13px;
    color: var(--muted);
    font-weight: 600;
  }
  .valor {
    font-size: 28px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }
  small {
    font-size: 14px;
    color: var(--muted);
    font-weight: 400;
  }
  .ayuda {
    font-size: 12px;
    color: var(--muted);
  }
</style>
