<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { api } from '#lib/api/client.ts';
  import { ESTADOS, fechaCorta, PRIORIDADES, tonoEstado, TIPOS, type Estado } from '#lib/features/ordenes/etiquetas.ts';
  import NuevaOrden from '#lib/features/ordenes/NuevaOrden.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';

  const sesion = leerSesion();
  const veTodas = sesion.puede('ordenes.ver_todas');
  // Los enlaces del inicio llegan con el filtro puesto: ?estado=aviso, ?mias=1, ?nueva=1.
  const q = page.url.searchParams;
  const estadoInicial = q.get('estado');
  let filtro = $state<'abiertas' | Estado | ''>(
    estadoInicial && (estadoInicial in ESTADOS || estadoInicial === 'abiertas')
      ? (estadoInicial as 'abiertas' | Estado)
      : 'abiertas',
  );
  let mias = $state(!veTodas || q.get('mias') === '1');
  let nueva = $state(q.get('nueva') === '1');
  const ordenes = $derived(
    api('GET', '/api/ordenes', { query: { estado: filtro || undefined, mias: mias ? '1' : undefined } }),
  );
  const activos = api('GET', '/api/activos');
</script>

<div class="fila cabeza">
  <h1>Órdenes de trabajo</h1>
  {#if sesion.puede('ordenes.avisar')}
    <button class="btn primario" type="button" onclick={() => (nueva = !nueva)}>
      {sesion.puede('ordenes.planificar') ? 'Nueva orden' : 'Avisar de una avería'}
    </button>
  {/if}
</div>

{#if nueva}
  {#await activos then lista}
    <NuevaOrden
      planifica={sesion.puede('ordenes.planificar')}
      activos={lista}
      alCrear={(id) => goto(resolve('/ordenes/[id]', { id: String(id) }))}
    />
  {/await}
{/if}

<div class="fila filtros">
  <label class="campo">
    <span>Estado</span>
    <select bind:value={filtro}>
      <option value="abiertas">Abiertas</option>
      <option value="">Todas</option>
      {#each Object.entries(ESTADOS) as [valor, nombre] (valor)}<option value={valor}>{nombre}</option>{/each}
    </select>
  </label>
  {#if veTodas}
    <label class="fila"><input type="checkbox" bind:checked={mias} /> Solo las mías</label>
  {/if}
</div>

<Cargando promesa={ordenes}>
  {#snippet children(lista)}
    {#if lista.length === 0}
      <p class="muted">No hay órdenes con este filtro.</p>
    {:else}
      <table>
        <thead>
          <tr>
            <th>N.º</th><th>Máquina</th><th>Qué pasa</th><th>Tipo</th><th>Prioridad</th><th>Estado</th><th>
              Asignada a
            </th><th>Creada</th>
          </tr>
        </thead>
        <tbody>
          {#each lista as o (o.id)}
            <tr>
              <td><a href={resolve('/ordenes/[id]', { id: String(o.id) })}>{o.id}</a></td>
              <td>{o.activo_codigo}</td>
              <td><a href={resolve('/ordenes/[id]', { id: String(o.id) })}>{o.titulo}</a></td>
              <td>{TIPOS[o.tipo]}</td>
              <td>{PRIORIDADES[o.prioridad]}</td>
              <td><span class="chapa {tonoEstado(o.estado)}">{ESTADOS[o.estado]}</span></td>
              <td>{o.asignado ?? '—'}</td>
              <td>{fechaCorta(o.creada)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  {/snippet}
</Cargando>

<style>
  .cabeza {
    justify-content: space-between;
  }
  .filtros {
    margin: 16px 0;
  }
</style>
