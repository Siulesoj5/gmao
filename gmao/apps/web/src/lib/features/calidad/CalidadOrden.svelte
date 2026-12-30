<script lang="ts">
  import { untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { ESTADOS } from './vista.ts';

  /** Lo que no ha salido como debía en una orden, y desde aquí se apunta. */
  let { orden }: { orden: number } = $props();
  const sesion = leerSesion();
  const ve = sesion.puede('ordenes.ver_todas') && sesion.tieneModulo('mejora');
  const lista = ve ? api('GET', '/api/no-conformidades', { query: { orden_id: untrack(() => orden) } }) : null;
</script>

{#if ve}
  <h2>No conformidades</h2>
  {#await lista then l}
    {#if l?.length}
      <ul>
        {#each l as x (x.id)}
          <li>
            <a href={resolve('/no-conformidades/[id]', { id: String(x.id) })}>{x.titulo}</a>
            <span class="chapa {ESTADOS[x.estado].tono}">{ESTADOS[x.estado].nombre}</span>
          </li>
        {/each}
      </ul>
    {/if}
  {/await}
  {#if sesion.puede('ordenes.avisar')}
    <a class="btn" href="{resolve('/no-conformidades')}?orden={orden}">Apuntar algo que no ha salido bien</a>
  {/if}
{/if}
