<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { TIPOS_PROVEEDOR } from '#lib/features/proveedores/etiquetas.ts';
  import FormProveedor from '#lib/features/proveedores/FormProveedor.svelte';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';

  /** Tabla maestra de proveedores: de repuestos, servicios técnicos, fabricantes y subcontratas. */
  const sesion = leerSesion();
  const proveedores = api('GET', '/api/proveedores');
  let alta = $state(false);
  let buscar = $state('');
  let tipo = $state('');
  let verBajas = $state(false);
</script>

<div class="fila cabeza">
  <h1>Proveedores</h1>
  {#if sesion.puede('catalogos.gestionar')}
    <button class="btn primario" type="button" onclick={() => (alta = !alta)}>Nuevo proveedor</button>
  {/if}
</div>
{#if alta}
  <FormProveedor
    alGuardar={(id) => goto(resolve('/proveedores/[id]', { id: String(id) }))}
    alCancelar={() => (alta = false)}
  />
{/if}

<Cargando promesa={proveedores}>
  {#snippet children(lista)}
    {@const q = buscar.trim().toLowerCase()}
    {@const visibles = lista.filter(
      (p) =>
        (verBajas || p.activo) &&
        (!tipo || p.tipo === tipo) &&
        `${p.codigo} ${p.nombre} ${p.nif} ${p.contacto}`.toLowerCase().includes(q),
    )}
    <div class="fila filtros">
      <input type="search" placeholder="Buscar por nombre, código, NIF o contacto" bind:value={buscar} />
      <div class="pestanas" role="group" aria-label="Tipo">
        <button type="button" aria-pressed={tipo === ''} onclick={() => (tipo = '')}>Todos</button>
        {#each Object.entries(TIPOS_PROVEEDOR) as [v, n] (v)}
          <button type="button" aria-pressed={tipo === v} onclick={() => (tipo = v)}>{n}</button>
        {/each}
      </div>
      <label class="fila muted"><input type="checkbox" bind:checked={verBajas} /> Ver los dados de baja</label>
    </div>
    <div class="tabla-ancha">
      <table>
        <thead>
          <tr>
            <th>Código</th><th>Nombre</th><th>Tipo</th><th>Contacto</th><th class="num">Plazo pactado</th>
            <th class="num">Pedidos</th><th class="num">Repuestos</th><th class="num">Trabajos</th>
          </tr>
        </thead>
        <tbody>
          {#each visibles as p (p.id)}
            <tr class:inactiva={!p.activo}>
              <td><a href={resolve('/proveedores/[id]', { id: String(p.id) })}>{p.codigo}</a></td>
              <td>
                {p.nombre}
                {#if !p.homologado}<span class="chapa alerta">No homologado</span>
                {:else if !p.homologacion_vigente}<span class="chapa alerta">Homologación caducada</span>{/if}
              </td>
              <td>{TIPOS_PROVEEDOR[p.tipo]}</td>
              <td>{[p.contacto, p.telefono].filter(Boolean).join(' · ') || '—'}</td>
              <td class="num">{p.plazo_entrega_dias === null ? '—' : `${p.plazo_entrega_dias} d`}</td>
              <td class="num">{p.pedidos}</td>
              <td class="num">{p.repuestos}</td>
              <td class="num">{p.intervenciones}</td>
            </tr>
          {:else}
            <tr>
              <td colspan="8" class="muted">No hay proveedores{buscar || tipo ? ' que coincidan' : ' todavía'}.</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/snippet}
</Cargando>

<style>
  .filtros {
    gap: 8px 24px;
    margin-bottom: 8px;
  }
  .filtros .pestanas {
    margin: 0;
  }
  input[type='search'] {
    width: min(340px, 100%);
  }
</style>
