<script lang="ts">
  import { avisos } from './toast.svelte.ts';
</script>

<div class="pila no-imprimir">
  {#each avisos.items as a (a.id)}
    <div
      class="aviso {a.tipo}"
      role={a.tipo === 'error' ? 'alert' : 'status'}
      onpointerenter={() => avisos.parar(a.id)}
      onpointerleave={() => avisos.seguir(a)}
      onfocusin={() => avisos.parar(a.id)}
      onfocusout={() => avisos.seguir(a)}
    >
      <span>{a.texto}</span>
      {#if a.deshacer}<button type="button" onclick={a.deshacer}>Deshacer</button>{/if}
    </div>
  {/each}
</div>

<style>
  .pila {
    position: fixed;
    left: 50%;
    bottom: 24px;
    transform: translateX(-50%);
    display: grid;
    justify-items: center;
    gap: 8px;
    width: max-content;
    max-width: calc(100vw - 24px);
    z-index: 60;
  }
  .aviso {
    display: flex;
    align-items: center;
    gap: 16px;
    background: var(--text);
    color: var(--panel);
    padding: 10px 16px;
    border-radius: var(--radius);
    box-shadow: var(--shadow-lg);
  }
  .aviso button {
    margin: -6px -8px -6px 0;
    padding: 8px;
    border: 0;
    border-radius: 6px;
    background: none;
    color: inherit;
    font: inherit;
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 3px;
    cursor: pointer;
  }
  .aviso button:hover {
    background: color-mix(in srgb, currentColor 15%, transparent);
  }
  .aviso button:focus-visible {
    outline: 2px solid currentColor;
  }
  .aviso.error {
    background: var(--danger);
    color: #fff;
  }
</style>
