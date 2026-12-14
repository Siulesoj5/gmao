<script lang="ts">
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import type { Sesion } from './sesion.svelte.ts';
  import TarjetaAcceso from './TarjetaAcceso.svelte';

  let { sesion }: { sesion: Sesion } = $props();
  let email = $state('');
  let password = $state('');
  const form = new EstadoForm();

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(() => sesion.entrar(email.trim(), password));
  }
</script>

<TarjetaAcceso titulo="GMAO" onsubmit={enviar}>
  <p class="muted">Entra con tu cuenta.</p>
  <label class="campo">
    <span>Email</span><input type="email" autocomplete="username" required bind:value={email} />
  </label>
  <label class="campo">
    <span>Contraseña</span><input type="password" autocomplete="current-password" required bind:value={password} />
  </label>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <button class="btn primario" disabled={form.ocupado}>Entrar</button>
</TarjetaAcceso>
