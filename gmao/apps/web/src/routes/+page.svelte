<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import Indicador from '#lib/features/indicadores/Indicador.svelte';
  import { ESTADOS, PRIORIDADES, tonoEstado } from '#lib/features/ordenes/etiquetas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';

  /** Inicio: lo que tengo pendiente y, para quien ve indicadores, cómo va el taller en los últimos 30 días. */
  const sesion = leerSesion();
  const yo = sesion.yo!;
  const mias = api('GET', '/api/ordenes', { query: { estado: 'abiertas', mias: '1' } });
  const avisos = sesion.puede('ordenes.planificar') ? api('GET', '/api/ordenes', { query: { estado: 'aviso' } }) : null;
  const hace30 = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  const resumen = sesion.puede('indicadores.ver')
    ? api('GET', '/api/indicadores/resumen', { query: { desde: hace30 } })
    : null;
</script>

<h1>Hola, {yo.nombre.split(' ')[0]}</h1>

{#if resumen}
  <h2>Últimos 30 días</h2>
  <Cargando promesa={resumen}>
    {#snippet children(r)}
      <div class="rejilla">
        <Indicador nombre="Disponibilidad" valor={r.disponibilidad} unidad="%" ayuda="Del conjunto del taller" />
        <Indicador nombre="MTBF" valor={r.mtbf} unidad="h" ayuda="Tiempo medio entre fallos" />
        <Indicador nombre="MTTR" valor={r.mttr} unidad="h" ayuda="Tiempo medio de reparación" />
        <Indicador nombre="Averías" valor={r.fallos} unidad="" ayuda="Correctivas terminadas" />
      </div>
    {/snippet}
  </Cargando>
{/if}

{#if avisos}
  <h2>Avisos por revisar</h2>
  <Cargando promesa={avisos}>
    {#snippet children(lista)}
      {#if lista.length === 0}<p class="muted">Ninguno.</p>{/if}
      <ul>
        {#each lista as o (o.id)}
          <li>
            <a href={resolve('/ordenes/[id]', { id: String(o.id) })}>{o.activo_codigo} · {o.titulo}</a>
            <span class="muted">({o.solicitante})</span>
          </li>
        {/each}
      </ul>
    {/snippet}
  </Cargando>
{/if}

<h2>{sesion.puede('ordenes.ejecutar') ? 'Mis órdenes y avisos abiertos' : 'Mis avisos abiertos'}</h2>
<Cargando promesa={mias}>
  {#snippet children(lista)}
    {#if lista.length === 0}
      <p class="muted">Nada pendiente.</p>
    {:else}
      <ul>
        {#each lista as o (o.id)}
          <li>
            <a href={resolve('/ordenes/[id]', { id: String(o.id) })}>{o.activo_codigo} · {o.titulo}</a>
            <span class="chapa {tonoEstado(o.estado)}">{ESTADOS[o.estado]}</span>
            <span class="muted">{PRIORIDADES[o.prioridad]}</span>
          </li>
        {/each}
      </ul>
    {/if}
  {/snippet}
</Cargando>

{#if sesion.puede('ordenes.avisar')}
  <p><a class="btn primario" href={resolve('/ordenes')}>Ir a órdenes de trabajo</a></p>
{/if}
