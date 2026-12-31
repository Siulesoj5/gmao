<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { alternar } from './sintomas.ts';

  /** Botones para decir qué se nota. Salen primero los más usados en las máquinas como esta. */
  let {
    activo,
    elegidos,
    cambiar,
  }: { activo: number; elegidos: readonly string[]; cambiar: (codigos: string[], nombres: string[]) => void } =
    $props();
  const PRIMEROS = 10;
  let todos = $state(false);
  const lista = $derived(api('GET', '/api/ordenes/sintomas/{activo}', { params: { activo } }).catch(() => []));
</script>

{#await lista then l}
  <div class="sintomas" role="group" aria-label="Qué se nota">
    {#each l.filter((s, i) => todos || i < PRIMEROS || elegidos.includes(s.codigo)) as s (s.codigo)}
      {@const puesto = elegidos.includes(s.codigo)}
      <button
        type="button"
        class="btn sutil"
        class:puesto
        aria-pressed={puesto}
        title={s.grupo}
        onclick={() => {
          const codigos = alternar(elegidos, s.codigo);
          cambiar(
            codigos,
            codigos.map((c) => l.find((x) => x.codigo === c)?.nombre ?? c),
          );
        }}
      >
        {s.nombre}
      </button>
    {/each}
    {#if l.length > PRIMEROS}
      <button type="button" class="btn sutil mas" onclick={() => (todos = !todos)}>
        {todos ? 'Ver menos' : 'Ver más'}
      </button>
    {/if}
  </div>
{/await}

<style>
  .sintomas {
    padding: 8px 0;
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .btn {
    font-size: 13px;
    padding: 4px 10px;
    background: var(--panel-2);
  }
  .puesto {
    outline: 2px solid var(--accent);
  }
  .mas {
    background: none;
    text-decoration: underline;
  }
</style>
