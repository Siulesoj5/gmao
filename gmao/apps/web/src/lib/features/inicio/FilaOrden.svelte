<script lang="ts">
  import { resolve } from '$app/paths';
  import { ESTADOS, PRIORIDADES, tonoEstado, type Orden } from '../ordenes/etiquetas.ts';
  import { haceCuanto, TONO_PRIORIDAD } from './resumen.ts';

  /** Una orden en las listas del inicio: marca de prioridad a la izquierda, máquina y título, estado y antigüedad. */
  let { orden: o }: { orden: Orden } = $props();
</script>

<li class={TONO_PRIORIDAD[o.prioridad]}>
  <a href={resolve('/ordenes/[id]', { id: String(o.id) })}>
    <span class="codigo">{o.activo_codigo}</span>
    <span class="titulo">{o.titulo}</span>
  </a>
  <span class="detalle">
    <span class="chapa {tonoEstado(o.estado)}">{ESTADOS[o.estado]}</span>
    <span class="muted">{PRIORIDADES[o.prioridad]} · {haceCuanto(o.creada)}</span>
  </span>
</li>

<style>
  li {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: baseline;
    gap: 4px 16px;
    padding: 10px 0 10px 14px;
    border-left: 3px solid var(--accent);
  }
  li.urgente {
    border-left-color: var(--danger);
  }
  li.alta {
    border-left-color: var(--warn);
  }
  li.baja {
    border-left-color: var(--border);
  }
  a {
    display: flex;
    gap: 10px;
    align-items: baseline;
    color: var(--text);
    text-decoration: none;
    min-width: 0;
  }
  a:hover .titulo {
    text-decoration: underline;
  }
  .codigo {
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .detalle {
    display: flex;
    gap: 12px;
    align-items: baseline;
    font-size: 13px;
  }
</style>
