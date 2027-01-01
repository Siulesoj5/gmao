<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { RELACIONES, vigente } from '#lib/features/maestros/marcas.ts';

  /** Las marcas que hoy fabrica, vende, representa o repara el proveedor. */
  let { proveedor }: { proveedor: number } = $props();
  const hoy = new Date().toLocaleDateString('sv-SE');
  const lleva = $derived(
    api('GET', '/api/marcas')
      .then((d) =>
        d.marcas.flatMap((m) =>
          m.proveedores
            .filter((p) => p.proveedor_id === proveedor && vigente(p, hoy))
            .map((p) => ({ clave: `${String(m.id)}${p.relacion}`, marca: m.nombre, que: RELACIONES[p.relacion] })),
        ),
      )
      .catch(() => []),
  );
</script>

{#await lleva then lista}
  {#if lista.length}
    <h2 class="doc-seccion">Marcas que lleva <span class="n">{lista.length}</span></h2>
    <ul>
      {#each lista as x (x.clave)}
        <li>
          <a href="{resolve('/maestros')}?tabla=marcas">{x.marca}</a> <span class="muted">{x.que}</span>
        </li>
      {/each}
    </ul>
  {/if}
{/await}

<style>
  ul {
    list-style: none;
    margin: 0 0 16px;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 6px 18px;
  }
</style>
