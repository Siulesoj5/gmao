<script lang="ts">
  import { avisos } from './toast.svelte.ts';
</script>

<div class="pila">
  {#each avisos.items as a (a.id)}
    <div class="aviso {a.tipo}" role={a.tipo === 'error' ? 'alert' : 'status'}>{a.texto}</div>
  {/each}
</div>

<style>
  .pila {
    position: fixed;
    left: 50%;
    bottom: 24px;
    transform: translateX(-50%);
    display: grid;
    gap: 8px;
    z-index: 50;
  }
  .aviso {
    background: var(--text);
    color: var(--panel);
    padding: 10px 16px;
    border-radius: var(--radius);
    box-shadow: var(--shadow-lg);
  }
  .aviso.error {
    background: var(--danger);
    color: #fff;
  }
</style>
