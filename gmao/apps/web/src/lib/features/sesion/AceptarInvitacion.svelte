<script lang="ts">
  import { api, mensajeDeError } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaHora } from '#lib/ui/formato.ts';
  import type { Sesion } from './sesion.svelte.ts';
  import TarjetaAcceso from './TarjetaAcceso.svelte';

  /**
   * Abrir el enlace de una invitación (`/#invitacion=…`). Sin cuenta, la persona pone su nombre y su contraseña; con
   * cuenta, su contraseña de siempre, y se le añade la organización. Una invitación caducada, anulada o ya usada no
   * sirve.
   */
  let { sesion, codigo, alTerminar }: { sesion: Sesion; codigo: string; alTerminar: () => void } = $props();
  const datos = $derived(api('POST', '/api/invitaciones/consultar', { body: { codigo } }));
  let nombre = $state('');
  let password = $state('');
  const form = new EstadoForm();

  function aceptar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/invitaciones/aceptar', {
        body: { codigo, nombre: nombre.trim() || undefined, password },
      });
      alTerminar();
      await sesion.cargar();
    });
  }
</script>

<TarjetaAcceso titulo="Invitación" onsubmit={aceptar}>
  {#await datos}
    <p class="muted" role="status">Comprobando la invitación…</p>
  {:then d}
    <p>Te invitan a trabajar en <strong>{d.organizacion}</strong> con la cuenta {d.email}.</p>
    <p class="muted">Vale hasta {fechaHora(d.caduca)}.</p>
    {#if d.tiene_cuenta}
      <p class="muted">Ya tienes cuenta: entra con tu contraseña de siempre y se te añadirá esta organización.</p>
    {:else}
      <label class="campo">
        <span>Tu nombre</span><input data-solo="nombre" required maxlength="100" bind:value={nombre} />
      </label>
    {/if}
    <label class="campo">
      <span>{d.tiene_cuenta ? 'Tu contraseña' : 'Elige una contraseña (10 caracteres o más)'}</span>
      <input
        type="password"
        required
        minlength={d.tiene_cuenta ? undefined : 10}
        autocomplete={d.tiene_cuenta ? 'current-password' : 'new-password'}
        bind:value={password}
      />
    </label>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <button class="btn primario" disabled={form.ocupado}>Aceptar la invitación</button>
  {:catch e}
    <p class="error" role="alert">{mensajeDeError(e)}</p>
    <button class="btn" type="button" onclick={alTerminar}>Ir a entrar</button>
  {/await}
</TarjetaAcceso>
