<script lang="ts">
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import { TIPOS } from '#lib/features/documentos/etiquetas.ts';
  import Icono from '#lib/features/marco/Icono.svelte';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';

  /** La hoja para imprimir: con número si está apuntada, o avisando de que puede haber quedado antigua (copia 0). */
  const id = $derived(Number(page.params.id));
  const copia = $derived(Number(page.params.copia));
  const datos = $derived(
    Promise.all([
      api('GET', '/api/documentos/{id}', { params: { id } }),
      copia ? api('GET', '/api/documentos/{id}/distribucion', { params: { id } }) : null,
    ]),
  );
</script>

<p class="fila no-imprimir">
  <a href={resolve('/documentos/[id]', { id: String(id) })}>← Volver al documento</a>
  <button class="btn primario" type="button" onclick={() => window.print()}>
    <Icono nombre="printer" tamano={15} />Imprimir
  </button>
</p>
<Cargando promesa={datos}>
  {#snippet children([d, reparto])}
    {@const r = d.revisiones.find((x) => x.vale)}
    {@const k = reparto?.copias.find((x) => x.id === copia && x.vale && !x.recogida)}
    {#if !r || (copia && !k)}
      <p class="error">Esta copia ya no vale: no la imprimas.</p>
    {:else}
      <article>
        <header>
          <p class="sello">
            {#if k}Copia controlada n.º {k.numero} · {k.donde}{:else}Copia no controlada{/if}
          </p>
          <h1>{d.titulo}</h1>
          <p>
            {TIPOS[d.tipo]}
            {d.codigo} · Revisión {r.numero} · Vale desde el {fecha(r.vigor_desde)} · La aprobó {r.aprobada_por ?? '—'}
          </p>
          <p>
            {#if k}
              Entregada el {fecha(k.creado)}. Cuando cambie el documento, se recoge.
            {:else}
              Impresa el {fecha(fechaLocal())}. Antes de usarla, comprueba que sigue valiendo.
            {/if}
          </p>
        </header>
        {#if r.contenido}<p class="texto">{r.contenido}</p>{/if}
        {#if r.archivos.length}
          <h2>Va con estos archivos</h2>
          <p class="muted no-imprimir">Ábrelos e imprímelos aparte. Esta hoja va delante.</p>
          <ul>
            {#each r.archivos as a (a.id)}
              <li>
                <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- es un archivo de la API, no una pantalla -->
                <a href="/api/adjuntos/{a.id}" target="_blank" rel="noopener">{a.nombre}</a>
              </li>
            {/each}
          </ul>
        {/if}
      </article>
    {/if}
  {/snippet}
</Cargando>

<style>
  .fila {
    justify-content: space-between;
  }
  header {
    border-bottom: 2px solid var(--text);
    margin-bottom: 16px;
  }
  .sello {
    display: inline-block;
    margin: 0 0 8px;
    padding: 4px 10px;
    border: 2px solid var(--text);
    font-weight: 600;
  }
  .texto {
    white-space: pre-line;
    max-width: 80ch;
  }
</style>
