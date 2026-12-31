<script lang="ts">
  import { api } from '#lib/api/client.ts';
  import CampoFecha from '#lib/ui/CampoFecha.svelte';
  import { EstadoForm } from '#lib/ui/form.svelte.ts';
  import { fechaLocal } from '#lib/ui/formato.ts';
  import { avisos } from '#lib/ui/toast.svelte.ts';

  /** Apuntar las horas que ha trabajado quien estaba de guardia. */
  let {
    guardia,
    alGuardar,
    alCancelar,
  }: { guardia: { id: number; desde: string }; alGuardar: () => void; alCancelar: () => void } = $props();
  const hoy = fechaLocal();
  let dia = $state(hoy);
  let de = $state('');
  let a = $state('');
  let motivo = $state('');
  let orden = $state<number | null>(null);
  const form = new EstadoForm();
  function guardar(e: SubmitEvent) {
    e.preventDefault();
    void form.run(async () => {
      await api('POST', '/api/turnos/guardias/{id}/llamadas', {
        params: { id: guardia.id },
        body: { dia, de, a, motivo: motivo.trim(), orden_id: orden || null },
      });
      avisos.ok('Apuntado');
      alGuardar();
    });
  }
</script>

<form class="formulario" onsubmit={guardar}>
  <label class="campo">Qué día <CampoFecha required min={guardia.desde} max={hoy} bind:value={dia} /></label>
  <label class="campo">Empezó <input type="time" required bind:value={de} /></label>
  <label class="campo">Acabó <input type="time" required bind:value={a} /></label>
  <label class="campo">
    Para qué fue <input required maxlength="300" placeholder="Se paró el compresor" bind:value={motivo} />
  </label>
  <label class="campo">
    Número de la orden, si la hay <input type="number" min="1" step="1" bind:value={orden} />
  </label>
  <p class="muted">Si acabó pasada la medianoche, pon el día en que empezó.</p>
  {#if form.error}<p class="error" role="alert">{form.error}</p>{/if}
  <div class="fila">
    <button class="btn primario" disabled={form.ocupado}>Apuntar</button>
    <button class="btn" type="button" onclick={alCancelar}>Cancelar</button>
  </div>
</form>

<style>
  form {
    width: 100%;
    max-width: 520px;
  }
  .fila {
    display: flex;
    gap: 10px;
  }
</style>
