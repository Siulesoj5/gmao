<script lang="ts">
  import type { Snippet } from 'svelte';
  import { resolve } from '$app/paths';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';

  /**
   * Las dos pestañas del panel de control (mi resumen y el taller), arriba del todo y con su icono. A la derecha, lo
   * que pase la página (en el taller, la organización).
   */
  let { actual, derecha }: { actual: 'resumen' | 'taller'; derecha?: Snippet } = $props();
  const sesion = leerSesion();
</script>

<div class="arriba">
  <nav class="pestanas" aria-label="Panel de control">
    <a href={resolve('/')} aria-current={actual === 'resumen' ? 'page' : undefined}>
      <Icono nombre="user" tamano={15} />Mi resumen
    </a>
    {#if sesion.puede('panel.ver')}
      <a href={resolve('/panel')} aria-current={actual === 'taller' ? 'page' : undefined}>
        <Icono nombre="factory" tamano={15} />Taller
      </a>
    {/if}
  </nav>
  {#if derecha}<div class="derecha">{@render derecha()}</div>{/if}
</div>

<style>
  .arriba {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 12px;
    border-bottom: 1px solid var(--border);
    margin: 0 0 22px;
  }
  .arriba .pestanas {
    border-bottom: 0;
    margin: 0;
  }
  .derecha {
    padding-bottom: 8px;
    color: var(--muted);
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
</style>
