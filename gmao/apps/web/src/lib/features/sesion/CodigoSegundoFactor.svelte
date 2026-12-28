<script lang="ts">
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import type { Sesion } from './sesion.svelte.ts';
  import TarjetaAcceso from './TarjetaAcceso.svelte';

  /** Segundo paso al entrar: el código de la aplicación de autenticación o uno de recuperación. */
  let { sesion }: { sesion: Sesion } = $props();
  let codigo = $state('');
  let sinMovil = $state(false);
  const form = new EstadoForm();

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      try {
        await sesion.segundoFactor(codigo);
      } finally {
        codigo = '';
      }
    });
  }
</script>

<TarjetaAcceso titulo="Segundo factor" onsubmit={enviar}>
  {#if sinMovil}
    <p class="muted">Escribe uno de los códigos de recuperación que guardaste. Cada uno vale una sola vez.</p>
    <label class="campo">
      <span>Código de recuperación</span>
      <input autocomplete="off" autocapitalize="characters" spellcheck="false" required bind:value={codigo} />
    </label>
  {:else}
    <p class="muted">Escribe el código de 6 cifras que enseña ahora tu aplicación de autenticación.</p>
    <label class="campo">
      <span>Código</span>
      <input inputmode="numeric" autocomplete="one-time-code" maxlength="7" required bind:value={codigo} />
    </label>
  {/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <button class="btn primario" disabled={form.ocupado}>Entrar</button>
  <button
    class="btn"
    type="button"
    onclick={() => {
      sinMovil = !sinMovil;
      codigo = '';
    }}
  >
    {sinMovil ? 'Usar la aplicación' : 'No tengo el móvil'}
  </button>
  <button class="btn sutil" type="button" onclick={() => sesion.salir()}>Salir</button>
</TarjetaAcceso>
