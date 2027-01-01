<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { euros } from '#lib/ui/formato.ts';
  import { ESTADOS_TRABAJO } from './trabajos.ts';

  /** Los presupuestos detallados de una orden, para quien ve los costes. */
  let { orden }: { orden: number } = $props();
  const sesion = leerSesion();
  const ve = sesion.puede('costes.ver') && sesion.tieneModulo('costes');
  const lista = $derived(ve ? api('GET', '/api/costes/trabajos', { query: { orden_id: orden } }) : Promise.resolve([]));
</script>

<Cargando promesa={lista} callado>
  {#snippet children(l)}
    {#each l.filter((x) => !x.cancelado) as x (x.id)}
      <p>
        Presupuesto: <a href={resolve('/costes/trabajos/[id]', { id: String(x.id) })}>{x.nombre}</a>
        <span class="chapa {ESTADOS_TRABAJO[x.estado].tono}">{ESTADOS_TRABAJO[x.estado].nombre}</span>
        {x.aprobado === null ? '' : euros(x.aprobado)}
      </p>
    {:else}
      {#if ve && sesion.puede('costes.gestionar')}
        <p><a href="{resolve('/costes/trabajos')}?orden={orden}">Hacer un presupuesto detallado</a></p>
      {/if}
    {/each}
  {/snippet}
</Cargando>
