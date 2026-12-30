<script lang="ts">
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import { fecha } from '#lib/ui/formato.ts';
  import { CLASES, queCubre, SITUACIONES } from './vista.ts';

  /** Los contratos y garantías de una máquina o de un proveedor, en su ficha. */
  let { activo, proveedor }: { activo?: number; proveedor?: number } = $props();
  const sesion = leerSesion();
  const ve = sesion.puede('proveedores.ver') && sesion.tieneModulo('externos');
  const gestiona = sesion.puede('costes.gestionar') && sesion.puede('costes.ver');
  const lista = $derived(
    ve
      ? api('GET', '/api/coberturas', { query: { activo_id: activo, proveedor_id: proveedor } }).catch(() => [])
      : null,
  );
</script>

{#if lista}
  {#await lista then l}
    {#if l.length || (activo && gestiona)}
      <h2>Contratos y garantías</h2>
      {#if l.length}
        <ul>
          {#each l as c (c.id)}
            <li>
              <a href={resolve('/contratos/[id]', { id: String(c.id) })}>{c.titulo}</a>
              <span class="chapa {SITUACIONES[c.situacion].tono}">{SITUACIONES[c.situacion].nombre}</span>
              <div class="muted">
                {CLASES[c.clase]}{activo ? ` de ${c.proveedor}` : ` de ${c.maquinas}`}{c.vence
                  ? `, hasta el ${fecha(c.vence)}`
                  : ''}. Cubre: {queCubre(c)}.
              </div>
            </li>
          {/each}
        </ul>
      {/if}
      {#if activo && gestiona}
        <p><a class="btn" href="{resolve('/contratos')}?maquina={activo}">Añadir contrato o garantía</a></p>
      {/if}
    {/if}
  {/await}
{/if}

<style>
  ul {
    list-style: none;
    padding: 0;
  }
  li {
    padding: 8px 0;
    border-bottom: 1px solid var(--border);
  }
</style>
