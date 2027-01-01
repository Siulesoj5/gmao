<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { fecha } from '#lib/ui/formato.ts';

  /** En la ficha de la máquina: el puesto que ocupa o los que ha ocupado. Sin ninguno, no sale. */
  let { activo }: { activo: number } = $props();
  const datos = $derived(api('GET', '/api/posiciones/maquina/{id}', { params: { id: activo } }).catch(() => []));
</script>

{#await datos then lista}
  {#if lista.length}
    {@const ahora = lista.find((x) => x.hasta === null)}
    {@const antes = lista.filter((x) => x.hasta !== null)}
    <div>
      <dt>Puesto</dt>
      <dd>
        {#if ahora}
          <a href={resolve('/activos/puestos/[id]', { id: String(ahora.id) })}>{ahora.codigo} · {ahora.nombre}</a>
        {:else}Ninguno ahora{/if}
        {#each antes.slice(0, 3) as x (`${x.id} ${x.desde}`)}
          <small class="muted">
            Antes, en <a href={resolve('/activos/puestos/[id]', { id: String(x.id) })}>{x.codigo}</a> hasta el {fecha(
              x.hasta!.slice(0, 10),
            )}
          </small>
        {/each}
      </dd>
    </div>
  {/if}
{/await}

<style>
  dt {
    font-size: 13px;
    color: var(--muted);
  }
  dd {
    margin: 2px 0 0;
  }
  small {
    display: block;
  }
</style>
