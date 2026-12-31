<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import FormNorma from '#lib/features/normas/FormNorma.svelte';
  import { ORIGENES, SITUACIONES } from '#lib/features/normas/vista.ts';
  import { leerSesion } from '#lib/features/sesion/contexto.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha, fechaLocal } from '#lib/ui/formato.ts';
  import { contiene } from '#lib/ui/texto.ts';

  /** Las leyes, normas y requisitos que hay que cumplir, y cuáles toca mirar. */
  const sesion = leerSesion();
  const lista = api('GET', '/api/normas');
  const hoy = fechaLocal();
  let nueva = $state(false);
  let buscar = $state('');
</script>

<h1>Leyes y normas</h1>
{#if nueva}
  <FormNorma
    alCerrar={() => (nueva = false)}
    alGuardar={(id) => void goto(resolve('/normas/[id]', { id: String(id) }))}
  />
{:else}
  <p class="muted">
    Lo que hay que cumplir, a qué afecta y qué edición vale. El programa no busca los cambios: avisa de cuándo toca
    mirarlo.
  </p>
  <div class="fila">
    {#if sesion.puede('documentos.editar')}
      <button class="btn primario" type="button" onclick={() => (nueva = true)}>Apuntar una</button>
    {/if}
    <input type="search" placeholder="Buscar" aria-label="Buscar" bind:value={buscar} />
  </div>
  <Cargando promesa={lista}>
    {#snippet children(l)}
      <ul>
        {#each l.filter((n) => contiene(`${n.codigo} ${n.titulo} ${n.ambito}`, buscar)) as n (n.id)}
          <li>
            <a href={resolve('/normas/[id]', { id: String(n.id) })}><strong>{n.codigo}</strong></a>
            <span class="chapa {SITUACIONES[n.situacion].tono}">{SITUACIONES[n.situacion].nombre}</span>
            {#if n.por_aprobar && n.situacion !== 'sin_aprobar'}<span class="chapa aviso">
                Versión por aprobar
              </span>{/if}
            {#if n.situacion !== 'retirada' && n.toca <= hoy}<span class="chapa aviso">Toca mirarla</span>{/if}
            <div>{n.titulo}</div>
            <div class="muted">
              {[ORIGENES[n.origen], n.ambito, n.edicion].filter(Boolean).join('. ')}.
              {n.mirada ? `Se miró el ${fecha(n.mirada)}` : 'Sin mirar todavía'}{n.responsable
                ? `. ${n.responsable}`
                : ''}
            </div>
          </li>
        {:else}
          <li class="muted">{l.length ? 'Ninguna se llama así.' : 'Todavía no hay ninguna.'}</li>
        {/each}
      </ul>
    {/snippet}
  </Cargando>
{/if}

<style>
  .fila {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  ul {
    list-style: none;
    padding: 0;
    max-width: 820px;
  }
  li {
    padding: 12px 0;
    border-bottom: 1px solid var(--border);
  }
</style>
