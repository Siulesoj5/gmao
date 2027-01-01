<script lang="ts">
  import { untrack } from 'svelte';
  import { compararArchivos, compararTexto } from './comparar.ts';
  import type { Revision } from './etiquetas.ts';

  /** Qué cambia de una revisión a otra: los archivos, el enlace y el texto línea a línea. */
  let { revisiones }: { revisiones: readonly Revision[] } = $props();
  const orden = $derived([...revisiones].sort((a, b) => a.numero - b.numero));
  let antes = $state(untrack(() => orden.at(-2)?.numero ?? 0));
  let ahora = $state(untrack(() => orden.at(-1)?.numero ?? 0));
  const a = $derived(orden.find((r) => r.numero === antes));
  const b = $derived(orden.find((r) => r.numero === ahora));
  const archivos = $derived(a && b ? compararArchivos(a.archivos, b.archivos) : []);
  const texto = $derived(a && b ? compararTexto(a.contenido, b.contenido) : []);
  const cambiaTexto = $derived(texto.some((l) => l.que !== 'igual'));
  const NOMBRE = { quitada: 'Se quita', nueva: 'Nuevo', igual: '' };
</script>

<details>
  <summary>Comparar dos revisiones</summary>
  <div class="fila">
    <label>
      De la
      <select bind:value={antes}>
        {#each orden as r (r.numero)}<option value={r.numero}>Revisión {r.numero}</option>{/each}
      </select>
    </label>
    <label>
      a la
      <select bind:value={ahora}>
        {#each orden as r (r.numero)}<option value={r.numero}>Revisión {r.numero}</option>{/each}
      </select>
    </label>
  </div>
  {#if a && b}
    {#if !archivos.length && !cambiaTexto && a.enlace === b.enlace}
      <p class="muted">Son iguales.</p>
    {/if}
    {#if archivos.length}
      <h3>Archivos</h3>
      <ul>
        {#each archivos as x, i (i)}
          <li><span class="chapa {x.que === 'nueva' ? 'bien' : 'alerta'}">{NOMBRE[x.que]}</span> {x.texto}</li>
        {/each}
      </ul>
    {/if}
    {#if a.enlace !== b.enlace}<p>Cambia el enlace al original.</p>{/if}
    {#if cambiaTexto}
      <h3>Texto</h3>
      <div class="texto">
        {#each texto as l, i (i)}
          <div class={l.que}>
            <span aria-hidden="true">{l.que === 'nueva' ? '+' : l.que === 'quitada' ? '−' : ''}</span>
            <svelte:element this={l.que === 'nueva' ? 'ins' : l.que === 'quitada' ? 'del' : 'span'}>
              {l.texto}
            </svelte:element>
          </div>
        {/each}
      </div>
    {/if}
  {/if}
</details>

<style>
  details {
    margin: 12px 0;
  }
  .fila {
    margin: 10px 0;
  }
  label {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  ul {
    list-style: none;
    padding: 0;
  }
  li {
    padding: 3px 0;
  }
  .texto {
    max-width: 80ch;
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 8px 0;
  }
  .texto > div {
    display: grid;
    grid-template-columns: 22px minmax(0, 1fr);
    padding: 2px 12px;
    min-height: 1.5em;
    overflow-wrap: anywhere;
  }
  .nueva {
    background: color-mix(in srgb, var(--ok) 16%, transparent);
  }
  .quitada {
    background: color-mix(in srgb, var(--danger) 16%, transparent);
  }
  ins,
  del {
    text-decoration: none;
  }
</style>
