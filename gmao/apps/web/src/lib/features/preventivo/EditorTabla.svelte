<script lang="ts">
  import SelectorMaestro from '#lib/features/maestros/SelectorMaestro.svelte';
  import Icono from '#lib/features/marco/Icono.svelte';
  import { columnaVacia, type TablaForm } from './pasos-gama.ts';

  /** Qué se mide y en qué puntos, en un paso que se rellena como una tabla. */
  let { tabla = $bindable(), paso }: { tabla: TablaForm; paso: number } = $props();
</script>

<div class="editor">
  <p class="muted">Qué se apunta de cada punto</p>
  {#each tabla.columnas as c, k (k)}
    <div class="fila">
      <input
        class="texto"
        placeholder="Por ejemplo, Temperatura"
        aria-label="Columna {k + 1} del paso {paso}"
        maxlength="60"
        bind:value={c.texto}
      />
      <select class="tipo" aria-label="Qué se pone en la columna {k + 1} del paso {paso}" bind:value={c.tipo}>
        <option value="numero">Medir</option>
        <option value="bien">Bien o mal</option>
        <option value="texto">Escribir</option>
      </select>
      {#if c.tipo === 'numero'}
        <SelectorMaestro
          lista="unidades"
          guarda="detalle"
          etiqueta="Unidad de la columna {k + 1}"
          vacio="Unidad…"
          texto={(u) => `${u.detalle} · ${u.nombre}`}
          bind:valor={c.unidad}
        />
        <input
          class="corto"
          type="number"
          step="any"
          placeholder="Mín."
          aria-label="Mínimo de la columna {k + 1}"
          bind:value={c.minimo}
        />
        <input
          class="corto"
          type="number"
          step="any"
          placeholder="Máx."
          aria-label="Máximo de la columna {k + 1}"
          bind:value={c.maximo}
        />
      {/if}
      <button class="btn sutil" type="button" onclick={() => tabla.columnas.splice(k, 1)}>Quitar</button>
    </div>
  {/each}
  {#if tabla.columnas.length < 6}
    <button class="btn sutil" type="button" onclick={() => tabla.columnas.push(columnaVacia())}>
      <Icono nombre="plus" tamano={15} />Añadir columna
    </button>
  {/if}
  <p class="muted">
    {tabla.puntos.length
      ? 'En qué puntos se mira'
      : 'Sin puntos, las filas las pone quien hace el trabajo. Si siempre son los mismos, apúntalos aquí.'}
  </p>
  {#each tabla.puntos as p, k (k)}
    <div class="fila">
      <input
        class="texto"
        placeholder="Por ejemplo, Rodamiento {k + 1}"
        aria-label="Punto {k + 1} del paso {paso}"
        maxlength="80"
        bind:value={p.texto}
      />
      <button class="btn sutil" type="button" onclick={() => tabla.puntos.splice(k, 1)}>Quitar</button>
    </div>
  {/each}
  {#if tabla.puntos.length < 40}
    <button class="btn sutil" type="button" onclick={() => tabla.puntos.push({ id: null, texto: '' })}>
      <Icono nombre="plus" tamano={15} />Añadir punto
    </button>
  {/if}
</div>

<style>
  .editor {
    flex: 1 1 100%;
    min-width: 0;
    display: grid;
    justify-items: start;
    gap: 6px;
    padding-left: 12px;
    border-left: 2px solid var(--border);
  }
  .editor p {
    margin: 4px 0 0;
    font-size: 13px;
  }
  .fila {
    flex-wrap: wrap;
  }
  .texto {
    flex: 1 1 200px;
    min-width: 0;
  }
  .tipo {
    width: auto;
  }
  .corto {
    width: 104px;
  }
</style>
