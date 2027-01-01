<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { dondeEsta, tarda } from './salidas.ts';

  /** Las máquinas que no están en su sitio. Si están todas, no se enseña. */
  const datos = api('GET', '/api/activos/fuera').catch(() => []);
</script>

{#await datos then lista}
  {#if lista.length}
    {@const tarde = lista.filter(tarda).length}
    <details open={tarde > 0}>
      <summary>
        {lista.length === 1 ? 'Una máquina está' : `${lista.length} máquinas están`} fuera de su sitio
        {#if tarde}
          <span class="chapa alerta">{tarde === 1 ? '1 tenía' : `${tarde} tenían`} que haber vuelto</span>
        {/if}
      </summary>
      <ul>
        {#each lista as x (x.id)}
          <li>
            <a href={resolve('/activos/[id]', { id: String(x.activo_id) })}>{x.codigo} · {x.nombre}</a>
            <span class="muted">{dondeEsta(x)}</span>
          </li>
        {/each}
      </ul>
    </details>
  {/if}
{/await}

<style>
  details {
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 10px 14px;
    margin-bottom: 14px;
  }
  summary {
    cursor: pointer;
  }
  ul {
    display: grid;
    gap: 6px;
    margin: 10px 0 0;
    padding-left: 18px;
  }
</style>
