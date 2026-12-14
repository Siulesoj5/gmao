<script lang="ts">
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import type { Sesion } from './sesion.svelte.ts';
  import TarjetaAcceso from './TarjetaAcceso.svelte';

  /** La primera vez que se entra con la contraseña que puso el administrador, hay que cambiarla. */
  let { sesion }: { sesion: Sesion } = $props();
  let nueva = $state('');
  let repetida = $state('');
  const form = new EstadoForm();
  const distintas = $derived(repetida !== '' && nueva !== repetida);

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    if (nueva !== repetida) {
      form.error = 'Las dos contraseñas no coinciden';
      return;
    }
    void form.run(() => sesion.cambiarContrasena(nueva));
  }
</script>

<TarjetaAcceso titulo="Pon tu contraseña" onsubmit={enviar}>
  <p class="muted">
    Al menos 10 caracteres, con mayúsculas, minúsculas, algún número y algún símbolo, y sin tu nombre ni tu email.
  </p>
  <label class="campo">
    <span>Contraseña nueva</span><input type="password" autocomplete="new-password" required bind:value={nueva} />
  </label>
  <label class="campo">
    <span>Repite la contraseña</span><input
      type="password"
      autocomplete="new-password"
      required
      bind:value={repetida}
    />
  </label>
  {#if distintas}<p class="muted">Las dos contraseñas no coinciden.</p>{/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <button class="btn primario" disabled={form.ocupado}>Guardar y entrar</button>
  <button class="btn" type="button" onclick={() => sesion.salir()}>Salir</button>
</TarjetaAcceso>
