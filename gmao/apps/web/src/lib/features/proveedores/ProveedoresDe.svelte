<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { type Candidato, queHay, TRATOS } from './alcance.ts';

  /** Qué proveedores valen para una máquina. En una orden, con `alElegir`, se puede elegir de aquí. */
  let {
    activo,
    especialidad = '',
    alElegir,
  }: { activo: number; especialidad?: string; alElegir?: (id: number) => void } = $props();
  const sesion = leerSesion();
  const ve = sesion.puede('proveedores.ver') && sesion.tieneModulo('proveedores');
  const lista = $derived(
    ve
      ? api('GET', '/api/alcance/maquina/{id}', { params: { id: activo }, query: { especialidad } }).catch(() => [])
      : Promise.resolve([]),
  );
  const puede = (x: Candidato) => x.homologado && x.trato !== 'excluido';
</script>

{#await lista then l}
  {#if l.length}
    {#if alElegir}<p class="muted">Lo que se sabe de cada uno para esta máquina:</p>{:else}<h2>
        Proveedores para esta máquina
      </h2>{/if}
    <ul>
      {#each l as x (x.proveedor_id)}
        <li>
          <a href={resolve('/proveedores/[id]', { id: String(x.proveedor_id) })}>{x.proveedor}</a>
          {#if x.trato}<span class="chapa {TRATOS[x.trato].tono}">{TRATOS[x.trato].nombre}</span>{/if}
          {#if !x.homologado}<span class="chapa aviso">Sin homologación en vigor</span>{/if}
          {#if !x.papeles}<span class="chapa aviso">Le faltan papeles</span>{/if}
          <span class="muted">{queHay(x)}</span>
          {#if alElegir && puede(x)}
            <button class="btn sutil" type="button" onclick={() => alElegir(x.proveedor_id)}>Elegir</button>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
{/await}

<style>
  ul {
    padding-left: 20px;
  }
  li + li {
    margin-top: 6px;
  }
</style>
