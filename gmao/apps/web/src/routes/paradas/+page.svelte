<script lang="ts">
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { api } from '#lib/api/client.ts';
  import Datos from '#lib/features/paradas/Datos.svelte';
  import { ESTADOS } from '#lib/features/paradas/vista.ts';
  import Cargando from '#lib/ui/Cargando.svelte';
  import { fecha } from '#lib/ui/formato.ts';

  /** Las paradas programadas: las que vienen y las hechas. */
  const lista = api('GET', '/api/paradas');
  let nueva = $state(false);
</script>

<h1>Paradas programadas</h1>
<Cargando promesa={lista}>
  {#snippet children(l)}
    {#if nueva}
      <Datos
        otras={l}
        alCancelar={() => (nueva = false)}
        alGuardar={(id) => void goto(resolve('/paradas/[id]', { id: String(id) }))}
      />
    {:else}
      <p class="muted">
        Cuando hay que parar máquinas varios días para hacer varios trabajos. Dice qué va antes de qué, cuándo se acaba
        y qué no se puede retrasar.
      </p>
      <button class="btn primario" type="button" onclick={() => (nueva = true)}>Proponer una parada</button>
      <ul>
        {#each l as p (p.id)}
          <li>
            <a href={resolve('/paradas/[id]', { id: String(p.id) })}><strong>{p.nombre}</strong></a>
            <span class="chapa {ESTADOS[p.estado].tono}">{ESTADOS[p.estado].nombre}</span>
            <div class="muted">
              Del {fecha(p.desde)} al {fecha(p.hasta)}. {p.maquinas ?? 'Sin máquinas'}. {p.hechos} de {p.trabajos}
              trabajos hechos{p.responsable ? `. ${p.responsable}` : ''}
            </div>
          </li>
        {:else}<li class="muted">No hay ninguna.</li>{/each}
      </ul>
    {/if}
  {/snippet}
</Cargando>

<style>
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
