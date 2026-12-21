<script lang="ts">
  import { resolve } from '$app/paths';
  import Icono from '#lib/features/marco/Icono.svelte';
  import type { NombreIcono } from '#lib/features/marco/iconos.ts';

  /**
   * Un número grande de la tira de arriba del inicio, que se puede pulsar para ir a la lista de lo que cuenta (con su
   * filtro). Debajo, una línea que le da contexto («CNC-03 · urgente», «todo repartido»). Sin recuadro: las cifras se
   * separan con una línea fina.
   */
  let {
    valor,
    nombre,
    ruta,
    filtro = '',
    alerta = false,
    pie = '',
    icono,
  }: {
    valor: number;
    nombre: string;
    ruta: '/ordenes' | '/preventivo';
    filtro?: string;
    alerta?: boolean;
    pie?: string;
    icono?: NombreIcono;
  } = $props();
</script>

<a class="cifra" class:alerta={alerta && valor > 0} class:cero={valor === 0} href="{resolve(ruta)}{filtro}">
  <span class="nombre">
    {#if icono}<Icono nombre={icono} tamano={15} />{/if}{nombre}
  </span>
  <span class="valor">{valor}</span>
  {#if pie}<span class="pie">{pie}</span>{/if}
</a>

<style>
  .cifra {
    display: grid;
    align-content: start;
    gap: 2px;
    color: var(--text);
    text-decoration: none;
    padding: 0 20px;
    border-left: 1px solid var(--border);
  }
  .cifra:first-child {
    border-left: 0;
    padding-left: 0;
  }
  .cifra:hover .nombre {
    text-decoration: underline;
  }
  .nombre {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--muted);
    font-size: 13.5px;
  }
  .valor {
    font-size: 40px;
    line-height: 1.1;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.02em;
  }
  .pie {
    color: var(--muted);
    font-size: 13px;
  }
  .cero .valor {
    color: var(--muted);
  }
  .alerta .valor {
    color: var(--danger);
  }
</style>
