<script lang="ts">
  import type { Snippet } from 'svelte';

  /** El recuadro centrado de entrar, crear la primera cuenta o cambiar la contraseña. */
  let { titulo, onsubmit, children }: { titulo: string; onsubmit: (e: SubmitEvent) => void; children: Snippet } =
    $props();
</script>

<main class="acceso">
  <form class="tarjeta" {onsubmit}>
    <h1>{titulo}</h1>
    {@render children()}
  </form>
</main>

<style>
  .acceso {
    min-height: 90dvh;
    display: grid;
    place-items: center;
    padding: 16px;
  }
  .tarjeta {
    width: min(380px, 100%);
    display: grid;
    gap: 14px;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 24px;
    box-shadow: var(--shadow);
  }
  h1 {
    margin: 0;
    font-size: 20px;
  }
</style>
