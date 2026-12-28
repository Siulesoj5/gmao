<script lang="ts">
  import AltaSegundoFactor from './AltaSegundoFactor.svelte';
  import type { Sesion } from './sesion.svelte.ts';

  /** Quien tiene que usar segundo factor y aún no lo tiene no sigue hasta configurarlo. */
  let { sesion }: { sesion: Sesion } = $props();
</script>

<main>
  <div class="hoja">
    <h1>Protege tu cuenta</h1>
    <p class="muted">
      Tu cuenta necesita un segundo factor: además de la contraseña, un código que da una aplicación de tu móvil. Se
      configura una vez.
    </p>
    <AltaSegundoFactor alTerminar={() => void sesion.cargar()} />
    <button class="btn sutil" type="button" onclick={() => sesion.salir()}>Salir</button>
  </div>
</main>

<style>
  main {
    min-height: 90dvh;
    display: grid;
    place-items: center;
    padding: 16px;
  }
  .hoja {
    width: min(380px, 100%);
    display: grid;
    gap: 18px;
  }
  h1,
  p {
    margin: 0;
  }
  h1 {
    font-size: 24px;
  }
</style>
