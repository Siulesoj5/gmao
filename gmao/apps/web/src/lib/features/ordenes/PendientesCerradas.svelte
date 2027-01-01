<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';

  /** Lo que sigue pendiente de órdenes que ya se cerraron. Si no hay nada, no se enseña. */
  const datos = api('GET', '/api/ordenes/condiciones').catch(() => []);
  const hoy = fechaLocal();
</script>

{#await datos then lista}
  {#if lista.length}
    {@const tarde = lista.filter((x) => x.limite < hoy).length}
    <details open={tarde > 0}>
      <summary>
        {lista.length === 1 ? 'Queda una cosa pendiente' : `Quedan ${lista.length} cosas pendientes`} de órdenes ya cerradas
        {#if tarde}<span class="chapa alerta">{tarde === 1 ? '1 pasada' : `${tarde} pasadas`} de fecha</span>{/if}
      </summary>
      <ul>
        {#each lista as x (x.id)}
          <li>
            <a href={resolve('/ordenes/[id]', { id: String(x.orden_id) })}>{x.que}</a>
            <span class="muted">
              {x.activo_codigo}, orden {x.orden_id} · {x.responsable ?? 'Nadie se encarga'} · antes del {fecha(
                x.limite,
              )}
            </span>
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
