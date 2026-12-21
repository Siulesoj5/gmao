<script lang="ts" generics="T">
  import type { Snippet } from 'svelte';
  import { menuContextual } from './clic-derecho.ts';
  import type { EntradaMenu } from './menu.svelte.ts';

  /** Una columna por grupo (estado, existencias…), con una tarjeta por elemento. Las mismas agrupaciones que la lista. */
  let {
    columnas,
    tarjeta,
    clave,
    menu,
  }: {
    columnas: readonly { nombre: string; tono?: string; elementos: readonly T[] }[];
    tarjeta: Snippet<[T]>;
    clave: (e: T) => string | number;
    /** El clic derecho de cada tarjeta. */
    menu?: (e: T) => EntradaMenu[];
  } = $props();
</script>

<div class="kanban">
  {#each columnas as c (c.nombre)}
    <section class="columna" aria-label={c.nombre}>
      <h3><span class="chapa {c.tono ?? ''}">{c.nombre}</span> <span class="n">{c.elementos.length}</span></h3>
      <div class="tarjetas">
        {#each c.elementos as e (clave(e))}
          <div class="tarjeta" use:menuContextual={() => menu?.(e) ?? []}>{@render tarjeta(e)}</div>
        {:else}
          <p class="vacia">Ninguna</p>
        {/each}
      </div>
    </section>
  {/each}
</div>

<style>
  .kanban {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(210px, 1fr);
    gap: 14px;
    overflow-x: auto;
    padding-bottom: 8px;
    align-items: start;
  }
  .columna {
    background: var(--panel-2);
    border-radius: 9px;
    padding: 10px;
    min-width: 0;
  }
  h3 {
    font-size: 14px;
    margin: 0 0 10px;
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .n {
    color: var(--muted);
    font-weight: 450;
  }
  .tarjetas {
    display: grid;
    gap: 8px;
  }
  .tarjeta {
    background: var(--hoja);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 10px 12px;
    font-size: 13.5px;
  }
  .vacia {
    color: var(--muted);
    font-size: 13px;
    margin: 4px 2px;
  }
</style>
