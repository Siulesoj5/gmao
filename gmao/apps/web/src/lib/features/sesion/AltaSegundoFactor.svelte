<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import { trazadoQr } from '#lib/features/activos/qr.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import CodigosRecuperacion from './CodigosRecuperacion.svelte';

  /**
   * Alta del segundo factor, o cambio de móvil si ya lo había: la contraseña, el QR para la aplicación de
   * autenticación, el primer código y, al final, los códigos de recuperación (solo se ven esta vez).
   */
  let { cambio = false, alTerminar }: { cambio?: boolean; alTerminar: () => void } = $props();
  let password = $state('');
  let actual = $state('');
  let codigo = $state('');
  let alta = $state<{ secreto: string; uri: string } | null>(null);
  let codigos = $state<string[] | null>(null);
  const form = new EstadoForm();
  const qr = $derived(alta ? trazadoQr(alta.uri) : null);

  function preparar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      alta = await api('POST', '/api/yo/segundo-factor/preparar', {
        body: { password, codigo: cambio ? actual : undefined },
      });
      password = actual = '';
    });
  }

  function confirmar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      codigos = (await api('POST', '/api/yo/segundo-factor/confirmar', { body: { codigo } })).codigos;
    });
  }
</script>

{#if codigos}
  <CodigosRecuperacion {codigos} {alTerminar} />
{:else if alta && qr}
  <form class="pasos" onsubmit={confirmar}>
    <p>
      Abre tu aplicación de autenticación (Google Authenticator, Microsoft Authenticator u otra) y escanea el código.
    </p>
    <svg viewBox="0 0 {qr.lado} {qr.lado}" shape-rendering="crispEdges" role="img" aria-label="Código QR del alta">
      <rect width={qr.lado} height={qr.lado} fill="#fff" />
      <path d={qr.d} fill="#000" />
    </svg>
    <details>
      <summary>No puedo escanearlo</summary>
      <p class="muted">Añade una cuenta a mano, basada en el tiempo, con esta clave:</p>
      <code>{alta.secreto.match(/.{1,4}/g)?.join(' ')}</code>
    </details>
    <label class="campo">
      <span>Código que enseña la aplicación</span>
      <input inputmode="numeric" autocomplete="one-time-code" maxlength="7" required bind:value={codigo} />
    </label>
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <button class="btn primario" disabled={form.ocupado}>Activar</button>
  </form>
{:else}
  <form class="pasos" onsubmit={preparar}>
    <label class="campo">
      <span>Tu contraseña</span>
      <input type="password" autocomplete="current-password" required bind:value={password} />
    </label>
    {#if cambio}
      <label class="campo">
        <span>Código del móvil de ahora, o uno de recuperación</span>
        <input autocomplete="one-time-code" maxlength="25" required bind:value={actual} />
      </label>
    {/if}
    {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
    <button class="btn primario" disabled={form.ocupado}>Seguir</button>
  </form>
{/if}

<style>
  .pasos {
    display: grid;
    gap: 14px;
    max-width: 380px;
  }
  .pasos p {
    margin: 0;
  }
  svg {
    width: 200px;
    justify-self: center;
    border-radius: 8px;
  }
  code {
    overflow-wrap: anywhere;
  }
</style>
