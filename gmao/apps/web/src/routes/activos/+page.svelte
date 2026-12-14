<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import AltaActivo from '#lib/features/activos/AltaActivo.svelte';
  import { ESTADOS_ACTIVO } from '#lib/features/activos/etiquetas.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';

  const sesion = leerSesion();
  let alta = $state(false);
  let buscar = $state('');
  const activos = api('GET', '/api/activos');
  const coincide = (a: { codigo: string; nombre: string; ubicacion: string }) =>
    `${a.codigo} ${a.nombre} ${a.ubicacion}`.toLowerCase().includes(buscar.trim().toLowerCase());
</script>

<div class="fila cabeza">
  <h1>Máquinas</h1>
  {#if sesion.puede('activos.editar')}
    <button class="btn primario" type="button" onclick={() => (alta = !alta)}>Nueva máquina</button>
  {/if}
</div>
{#if alta}<AltaActivo alCrear={(id) => goto(resolve('/activos/[id]', { id: String(id) }))} />{/if}

<input class="buscar" type="search" placeholder="Buscar por código, nombre o ubicación" bind:value={buscar} />

<Cargando promesa={activos}>
  {#snippet children(lista)}
    <table>
      <thead>
        <tr>
          <th>Código</th><th>Nombre</th><th>Clase</th><th>Criticidad</th><th>Estado</th><th class="num">
            Horas de uso
          </th><th class="num">OT abiertas</th>
        </tr>
      </thead>
      <tbody>
        {#each lista.filter(coincide) as a (a.id)}
          <tr>
            <td><a href={resolve('/activos/[id]', { id: String(a.id) })}>{a.codigo}</a></td>
            <td>{a.nombre}</td>
            <td>{a.clase ?? '—'}</td>
            <td>{a.criticidad}</td>
            <td><span class="chapa" class:alerta={a.estado === 'parada'}>{ESTADOS_ACTIVO[a.estado]}</span></td>
            <td class="num">{a.horas_uso.toLocaleString('es-ES')}</td>
            <td class="num">{a.ordenes_abiertas}</td>
          </tr>
        {:else}
          <tr><td colspan="7" class="muted">No hay máquinas{buscar ? ' que coincidan' : ' todavía'}.</td></tr>
        {/each}
      </tbody>
    </table>
  {/snippet}
</Cargando>

<style>
  .cabeza {
    justify-content: space-between;
  }
  .buscar {
    width: min(420px, 100%);
    margin-bottom: 12px;
  }
</style>
