<script lang="ts">
  import type { Icono } from './vistas.ts';

  /** Dibujo sencillo de la máquina según su clase. Hereda el color del texto. */
  let { icono }: { icono: Icono } = $props();
</script>

<svg viewBox="0 0 64 48" aria-hidden="true">
  {#if icono === 'torno'}
    <!-- Bancada, cabezal con plato, pieza, contrapunto y patas -->
    <path d="M6 34h52M10 34v8M54 34v8" />
    <rect x="8" y="14" width="14" height="20" rx="2" />
    <circle cx="26" cy="22" r="5" />
    <path d="M31 22h15" />
    <path d="M46 18h8v10h-8z" />
    <path d="M30 34v-4h10v4" />
  {:else if icono === 'fresadora'}
    <!-- Columna, cabezal con husillo y fresa, mesa y base -->
    <rect x="40" y="6" width="12" height="36" rx="2" />
    <path d="M40 10H22v10h18" />
    <path d="M28 20v6M25 26h6" />
    <rect x="12" y="30" width="28" height="5" rx="1" />
    <path d="M8 42h48" />
  {:else if icono === 'neumatica'}
    <!-- Calderín horizontal, manómetro y tubería -->
    <rect x="8" y="20" width="40" height="18" rx="9" />
    <circle cx="44" cy="11" r="6" />
    <path d="M44 11l2.5-2.5M44 17v3M48 29h10M14 38v4M42 38v4" />
  {:else}
    <!-- Engranaje -->
    <circle cx="32" cy="24" r="9" />
    <circle cx="32" cy="24" r="3" />
    <path d="M32 9v5M32 34v5M17 24h5M42 24h5M21.4 13.4l3.5 3.5M39.1 31.1l3.5 3.5M21.4 34.6l3.5-3.5M39.1 16.9l3.5-3.5" />
  {/if}
</svg>

<style>
  svg {
    width: 64px;
    height: 48px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
