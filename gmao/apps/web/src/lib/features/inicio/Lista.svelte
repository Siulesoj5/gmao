<script lang="ts">
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { type BloqueLista, cargar } from './lista.ts';
  import { BLOQUES } from './panel.ts';

  /** Una pieza del panel que es una lista corta: unas cuentas, lo primero que hay que mirar y a dónde ir a verlo todo. */
  let { cual }: { cual: BloqueLista } = $props();
  const datos = $derived(cargar(cual));
</script>

<!-- eslint-disable svelte/no-navigation-without-resolve -- las rutas llegan ya resueltas de lista.ts -->
<section>
  <Cargando promesa={datos}>
    {#snippet children(d)}
      <div class="cabeza">
        <h2><Icono nombre={BLOQUES[cual].icono} tamano={17} />{BLOQUES[cual].nombre}</h2>
        <a class="enlace" href={d.todo.ruta}>{d.todo.texto}</a>
      </div>
      {#if d.cuentas.length}
        <p class="cuentas">
          {#each d.cuentas as k (k.texto)}<span class={k.tono}><b>{k.n}</b> {k.texto}</span>{/each}
        </p>
      {/if}
      {#if d.filas.length}
        <ul>
          {#each d.filas as f (f.clave)}
            <li>
              {#if f.ruta}<a href={f.ruta}>{f.texto}</a>{:else}<span>{f.texto}</span>{/if}
              <span class="detalle {f.tono}">{f.detalle}</span>
            </li>
          {/each}
        </ul>
      {:else if d.vacio}
        <p class="muted">{d.vacio}</p>
      {/if}
    {/snippet}
  </Cargando>
</section>

<style>
  .cabeza {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 12px;
  }
  h2 {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 16px;
    margin: 0;
  }
  .enlace {
    font-size: 14px;
    text-decoration: none;
    white-space: nowrap;
  }
  .cuentas {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 22px;
    margin: 10px 0 4px;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 6px 0 0;
  }
  li {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 9px 0;
    border-bottom: 1px solid var(--border);
    font-size: 14.5px;
  }
  li:last-child {
    border-bottom: 0;
  }
  li a {
    color: var(--text);
    text-decoration: none;
  }
  li a:hover {
    text-decoration: underline;
  }
  .detalle {
    color: var(--muted);
    white-space: nowrap;
  }
  .rojo {
    color: var(--danger);
  }
  .ambar {
    color: var(--warn);
  }
</style>
