<script lang="ts" generics="V extends string">
  import Icono from '#lib/features/marco/Icono.svelte';
  import type { NombreIcono } from '#lib/features/marco/iconos.ts';

  /** Lista, Kanban, Calendario (o Árbol, Tarjetas…): botones pegados; el elegido, en blanco. */
  let {
    opciones,
    valor,
    cambiar,
    etiqueta = 'Vista',
  }: {
    opciones: readonly { valor: V; nombre: string; icono: NombreIcono }[];
    valor: V;
    cambiar: (v: V) => void;
    etiqueta?: string;
  } = $props();
</script>

<div class="segmentado" role="group" aria-label={etiqueta}>
  {#each opciones as o (o.valor)}
    <button type="button" aria-pressed={o.valor === valor} onclick={() => cambiar(o.valor)}>
      <Icono nombre={o.icono} tamano={15} />
      {o.nombre}
    </button>
  {/each}
</div>

<style>
  .segmentado {
    max-width: 100%;
    overflow-x: auto;
    display: inline-flex;
    background: var(--panel-2);
    border-radius: 8px;
    padding: 3px;
    gap: 2px;
  }
  button {
    font: inherit;
    font-size: 13.5px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    border: 0;
    background: transparent;
    color: var(--muted);
    padding: 4px 11px;
    border-radius: 6px;
    cursor: pointer;
  }
  button:hover {
    color: var(--text);
  }
  button[aria-pressed='true'] {
    background: var(--hoja);
    color: var(--text);
    font-weight: 550;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.1);
  }
  @media (max-width: 720px) {
    .segmentado {
      flex-wrap: wrap;
    }
    button {
      padding: 4px 8px;
    }
  }
</style>
