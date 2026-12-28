<script lang="ts">
  import { copiar } from '#lib/ui/portapapeles.ts';

  /** Los códigos de recuperación recién creados. El servidor no los puede volver a enseñar. */
  let { codigos, alTerminar }: { codigos: string[]; alTerminar: () => void } = $props();
  let guardados = $state(false);
</script>

<div class="codigos">
  <p>
    <strong>Guarda estos códigos fuera del móvil.</strong> Sirven para entrar si lo pierdes, cada uno una sola vez, y no se
    vuelven a enseñar.
  </p>
  <ul>
    {#each codigos as x (x)}<li><code>{x}</code></li>{/each}
  </ul>
  <button class="btn" type="button" onclick={() => copiar(codigos.join('\n'), 'Códigos copiados')}>Copiar</button>
  <label class="fila"><input type="checkbox" bind:checked={guardados} /><span>Los he guardado</span></label>
  <button class="btn primario" type="button" disabled={!guardados} onclick={alTerminar}>Terminar</button>
</div>

<style>
  .codigos {
    display: grid;
    gap: 14px;
    max-width: 380px;
  }
  p {
    margin: 0;
  }
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(165px, 1fr));
    gap: 6px 12px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  code {
    white-space: nowrap;
  }
</style>
