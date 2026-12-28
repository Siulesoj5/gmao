<script lang="ts">
  import { alPedirConfirmacion } from '#lib/api/client.ts';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import type { Sesion } from './sesion.svelte.ts';

  /**
   * Sale sola cuando el servidor pide confirmar la identidad antes de una operación sensible. Al confirmarla, la
   * operación que se había pedido sigue adelante; al cancelar, no se hace.
   */
  let { sesion }: { sesion: Sesion } = $props();
  let dialogo = $state<HTMLDialogElement>();
  let abierta = $state(false);
  let valor = $state('');
  let resolver: ((ok: boolean) => void) | null = null;
  let pedida: Promise<boolean> | null = null;
  const conCodigo = $derived(sesion.yo?.segundo_factor === 'activo');
  const form = new EstadoForm();

  // Si dos operaciones lo piden a la vez, se pregunta una sola vez.
  function pedir(): Promise<boolean> {
    if (pedida) return pedida;
    valor = '';
    form.error = '';
    pedida = new Promise<boolean>((ok) => (resolver = ok));
    abierta = true;
    dialogo?.showModal();
    return pedida;
  }
  $effect(() => alPedirConfirmacion(pedir));

  function terminar(ok: boolean) {
    const fin = resolver;
    resolver = pedida = null;
    abierta = false;
    if (dialogo?.open) dialogo.close();
    fin?.(ok);
  }

  function enviar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      try {
        await sesion.verificar(conCodigo ? { codigo: valor } : { password: valor });
      } finally {
        valor = '';
      }
      terminar(true);
    });
  }
</script>

<dialog bind:this={dialogo} aria-labelledby="confirmar-titulo" onclose={() => terminar(false)}>
  {#if abierta}
    <form onsubmit={enviar}>
      <h2 id="confirmar-titulo">Confirma que eres tú</h2>
      <p class="muted">Es una operación delicada. Vale para los próximos 10 minutos.</p>
      {#if conCodigo}
        <label class="campo">
          <span>Código de la aplicación, o uno de recuperación</span>
          <input autocomplete="one-time-code" maxlength="25" required bind:value={valor} />
        </label>
      {:else}
        <label class="campo">
          <span>Tu contraseña</span>
          <input type="password" autocomplete="current-password" required bind:value={valor} />
        </label>
      {/if}
      {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
      <div class="fila">
        <button class="btn primario" disabled={form.ocupado}>Confirmar</button>
        <button class="btn" type="button" onclick={() => terminar(false)}>Cancelar</button>
      </div>
    </form>
  {/if}
</dialog>

<style>
  dialog {
    width: min(400px, calc(100vw - 32px));
    padding: 20px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--hoja);
    color: var(--text);
    box-shadow: var(--shadow-lg);
  }
  dialog::backdrop {
    background: rgb(15 23 42 / 0.45);
  }
  form {
    display: grid;
    gap: 14px;
  }
  h2,
  p {
    margin: 0;
  }
</style>
