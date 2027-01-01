<script lang="ts" generics="T">
  import Icono from '#lib/features/marco/Icono.svelte';
  import type { ListaColumnas } from './columnas.svelte.ts';

  /**
   * El nombre de una columna y su flecha, dentro de un `th`. Pulsar el nombre ordena (y otra vez, al revés); la flecha
   * abre el menú para ordenar y filtrar, que pinta FiltrosColumnas. La flecha señala el sentido si la lista va ordenada
   * por esta columna, y sale un embudo si tiene un filtro puesto.
   */
  let { lista, columna }: { lista: ListaColumnas<T>; columna: string } = $props();
  const nombre = $derived(lista.columnas[columna]!.nombre);
  const sentido = $derived(lista.sentido(columna));
  const filtrada = $derived(lista.filtrada(columna));
  const abierta = $derived(lista.abierto?.columna === columna);
</script>

<span class="columna" class:puesta={sentido || filtrada}>
  <button
    type="button"
    class="nombre"
    title="Ordenar por {nombre.toLowerCase()}"
    onclick={() => lista.alternar(columna)}
  >
    {nombre}
  </button>
  <button
    type="button"
    class="flecha"
    class:abierta
    aria-label="Ordenar y filtrar por {nombre.toLowerCase()}{filtrada ? ' (con filtro)' : ''}"
    aria-haspopup="dialog"
    aria-expanded={abierta}
    data-columna
    onclick={(e) => (abierta ? lista.cerrar() : lista.abrir(columna, e.currentTarget))}
  >
    {#if filtrada}<Icono nombre="filter" tamano={12} />{/if}
    {#if sentido}<Icono nombre={sentido === 'ascending' ? 'arrow-up' : 'arrow-down'} tamano={13} />{/if}
    {#if !filtrada && !sentido}<Icono nombre="chevron-down" tamano={13} />{/if}
  </button>
</span>

<style>
  .columna {
    display: inline-flex;
    align-items: center;
    gap: 1px;
    max-width: 100%;
  }
  button {
    font: inherit;
    color: inherit;
    border: 0;
    background: transparent;
    padding: 2px;
    margin: -4px 0;
    border-radius: 4px;
    cursor: pointer;
    /* 24 px: lo mínimo para acertar con el dedo (WCAG 2.2, 2.5.8). El margen evita que la cabecera crezca. */
    min-width: 24px;
    min-height: 24px;
  }
  .nombre {
    text-align: left;
    margin-left: -2px;
  }
  .nombre:hover {
    color: var(--text);
  }
  .flecha {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 1px;
    opacity: 0.6;
  }
  .flecha:hover,
  .flecha.abierta {
    opacity: 1;
    background: var(--hover);
  }
  .puesta {
    color: var(--link);
    font-weight: 600;
  }
  .puesta .flecha {
    opacity: 1;
  }
  .puesta .nombre:hover {
    color: var(--link);
  }
  button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 0;
  }
</style>
