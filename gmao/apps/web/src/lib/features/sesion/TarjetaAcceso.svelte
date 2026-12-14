<script lang="ts">
  import type { Snippet } from 'svelte';

  /** El formulario centrado de entrar, crear la primera cuenta o cambiar la contraseña. */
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
    gap: 18px;
  }
  h1 {
    margin: 0 0 4px;
    font-size: 24px;
  }
</style>
