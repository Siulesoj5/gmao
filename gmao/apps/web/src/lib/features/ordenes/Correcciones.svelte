<script lang="ts">
  import type { Esquema } from '#lib/api/client.ts';
  import { fechaHora } from '#lib/ui/formato.ts';

  /** Lo que se corrigió después de apuntarlo: qué ponía, qué pone y por qué. */
  let { lista }: { lista: Esquema<'Correccion'>[] } = $props();
</script>

{#if lista.length}
  <details>
    <summary>{lista.length === 1 ? '1 corrección' : `${lista.length} correcciones`}</summary>
    <ul>
      {#each lista as x (x.id)}
        <li>
          {#if x.persona}<strong>{x.persona}</strong>.{/if}
          Ponía {x.antes}. {x.despues ? `Ahora pone ${x.despues}.` : 'Se quitó.'}
          <div class="muted">{x.motivo} · {x.usuario ?? 'Alguien que ya no está'}, {fechaHora(x.creado)}</div>
        </li>
      {/each}
    </ul>
  </details>
{/if}

<style>
  summary {
    cursor: pointer;
    padding: 6px 0;
  }
  ul {
    display: grid;
    gap: 8px;
    margin: 4px 0;
    padding-left: 20px;
  }
</style>
