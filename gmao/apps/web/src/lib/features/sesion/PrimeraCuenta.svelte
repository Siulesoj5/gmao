<script lang="ts">
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import type { Sesion } from './sesion.svelte.ts';
  import TarjetaAcceso from './TarjetaAcceso.svelte';

  /** Primer arranque: todavía no hay nadie. Quien lo instala crea la cuenta de administrador. */
  let { sesion }: { sesion: Sesion } = $props();
  let nombre = $state('');
  let email = $state('');
  let password = $state('');
  let demo = $state(false);
  const form = new EstadoForm();

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(() => sesion.primeraCuenta(nombre.trim(), email.trim(), password, demo));
  }
</script>

<TarjetaAcceso titulo="Primer arranque" onsubmit={enviar}>
  <p class="muted">Crea la cuenta de administrador. Después podrás dar de alta al resto del equipo.</p>
  <label class="campo"><span>Nombre</span><input data-solo="nombre" required bind:value={nombre} /></label>
  <label class="campo">
    <span>Email</span><input type="email" autocomplete="username" required bind:value={email} />
  </label>
  <label class="campo">
    <span>Contraseña</span><input
      type="password"
      autocomplete="new-password"
      minlength="10"
      required
      bind:value={password}
    />
  </label>
  <label class="fila">
    <input type="checkbox" bind:checked={demo} />
    <span>Cargar datos de demostración (un grupo con varias plantas, máquinas, órdenes y personas de ejemplo)</span>
  </label>
  {#if demo}
    <p class="muted">Las cuentas de ejemplo (por ejemplo, lucia@demo.example) entran con esta misma contraseña.</p>
  {/if}
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <button class="btn primario" disabled={form.ocupado}>Crear y entrar</button>
</TarjetaAcceso>
