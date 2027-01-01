<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { SITUACIONES, TIPOS } from './etiquetas.ts';

  /** Los documentos que valen para una máquina: los suyos, los de su clase y los de toda la organización. */
  let { activoId, puedeEditar }: { activoId: number; puedeEditar: boolean } = $props();
  const lista = $derived(api('GET', '/api/documentos', { query: { activo_id: activoId } }));
  const faltan = $derived(
    api('GET', '/api/documentos/exigencias', { query: { activo_id: activoId } }).then((l) => [
      ...new Set(l.filter((e) => e.faltan.length).map((e) => TIPOS[e.tipo].toLowerCase())),
    ]),
  );
</script>

<section>
  <h2>Documentos <span class="muted sub">· manuales, planos y procedimientos</span></h2>
  {#await faltan then l}
    {#if l.length}<p><span class="chapa alerta">Falta: {l.join(', ')}</span></p>{/if}
  {/await}
  <Cargando promesa={lista}>
    {#snippet children(docs)}
      {#if docs.length}
        <table>
          <thead><tr><th>Documento</th><th>Tipo</th><th>Revisión</th><th>Situación</th></tr></thead>
          <tbody>
            {#each docs as d (d.id)}
              <tr>
                <td>
                  <a href={resolve('/documentos/[id]', { id: String(d.id) })}>{d.titulo}</a>
                  <span class="codigo">{d.codigo}</span>
                </td>
                <td>{TIPOS[d.tipo]}</td>
                <td>{d.vigente ?? '—'}</td>
                <td><span class="chapa {SITUACIONES[d.situacion].tono}">{SITUACIONES[d.situacion].nombre}</span></td>
              </tr>
            {/each}
          </tbody>
        </table>
      {:else}<p class="muted">No hay ninguno que valga para esta máquina.</p>{/if}
    {/snippet}
  </Cargando>
  {#if puedeEditar}
    <p><a class="btn" href="{resolve('/documentos')}?nueva=1&activo={activoId}">Añadir un documento</a></p>
  {/if}
</section>

<style>
  .sub {
    font-weight: 400;
    font-size: 15px;
  }
  .codigo {
    margin-left: 6px;
  }
</style>
