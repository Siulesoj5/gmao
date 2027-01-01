<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';

  /** Lo que está guardado donde no debería. Si no hay nada, no se ve. */
  const lista = api('GET', '/api/almacen/sitio').catch(() => []);
</script>

{#await lista then l}
  {#if l.length}
    <details class="aviso">
      <summary>
        {l.length === 1
          ? 'Hay 1 repuesto que no está en su sitio'
          : `Hay ${l.length} repuestos que no están en su sitio`}
      </summary>
      <ul>
        {#each l as p (`${p.repuesto_id}-${p.almacen_id}`)}
          <li>
            <a href={resolve('/almacen/[id]', { id: String(p.repuesto_id) })}>{p.codigo} · {p.repuesto}</a>: {p.pega}.
          </li>
        {/each}
      </ul>
    </details>
  {/if}
{/await}

<style>
  summary {
    cursor: pointer;
  }
  ul {
    margin: 8px 0 0;
    padding-left: 20px;
  }
</style>
